/**
 * AudioManager: the one audio object scenes use (`ctx.audio`). Owns the Web Audio graph (category buses), the music director,
 * the SFX player (Howler sprite + synth), ambience and spatial emitters. Everything is driven by the event bus (wiring.ts)
 * and by a few direct calls from scenes: setScenes (SceneManager), setThreat (stealth loop), setWake (interior).
 */
import { Howl, Howler } from 'howler';
import sfxSprite from '../../data/sfxSprite.json';
import type { AudioDef } from '../assets/types';
import type { EventBus } from '../events';
import type { Settings } from '../settings';
import { Ambience } from './ambience';
import { EmitterSystem, type EmitterInfo } from './emitters';
import { categoryGain, heartbeatPeriod } from './mix';
import { ElementMusicBackend } from './musicBackend';
import { IDLE_INPUTS, MusicDirector, type MusicInputs, type SceneKind } from './musicDirector';
import { SfxPlayer, type PlayOpts } from './sfx';
import { Synth } from './synth';
import { CATEGORIES, type AudioConfig, type Category } from './types';
import { VoicePool } from './voices';
import { wireAudio } from './wiring';

export const SPRITE_IDS: ReadonlySet<string> = new Set(Object.keys(sfxSprite));

const KIND: Record<string, SceneKind> = { title: 'home', boss: 'duel' };
const CHASE_HOLD = 2.5;

export class AudioManager {
  readonly sfx: SfxPlayer;
  readonly voices: VoicePool;
  readonly director: MusicDirector;
  readonly ambience: Ambience;
  readonly emitters: EmitterSystem;
  /** Santa's position (spatial listener). */
  listener: { x: number; z: number } | null = null;
  unlocked = false;
  private muted = false;
  private settings = { musicVolume: 0.6, sfxVolume: 0.8 };
  private howlSprite: Howl;
  private jingles = new Map<string, Howl>();
  private ctx: AudioContext | null = null;
  private buses = new Map<Category, GainNode>();
  private synth: Synth | null = null;
  private backend: ElementMusicBackend;
  private inputs: MusicInputs = { ...IDLE_INPUTS };
  private chaseHold = 0;
  private ducks = new Set<string>();
  private wake = 0;
  private beatT = 0;
  private audition: number | null = null;
  private offWire: () => void;
  private offUnlock: () => void;
  region: string | null = null;
  /** Top scene kind (footstep surface, ambience). */
  top: SceneKind = 'none';

  constructor(private defs: Record<string, AudioDef>, baseUrl: string, bus: EventBus, readonly cfg: AudioConfig) {
    const both = (src: string) => [baseUrl + src, baseUrl + src.replace(/\.ogg$/, '.mp3')];
    this.howlSprite = new Howl({ src: both('audio/sfx/sprite.ogg'), sprite: sfxSprite as unknown as Record<string, [number, number]>, preload: true });
    for (const [id, d] of Object.entries(defs)) if (!d.loop && id.startsWith('jingle_')) this.jingles.set(id, new Howl({ src: both(d.src), preload: true }));
    this.ctx = Howler.ctx ?? null;
    if (this.ctx && Howler.masterGain) {
      this.synth = new Synth(this.ctx);
      for (const c of CATEGORIES) {
        const g = this.ctx.createGain();
        g.connect(Howler.masterGain);
        this.buses.set(c, g);
      }
    }
    this.voices = new VoicePool(cfg.voices);
    this.sfx = new SfxPlayer({
      cfg, voices: this.voices, sprite: this.howlSprite, spriteIds: SPRITE_IDS, jingles: this.jingles,
      synth: () => this.synth, ctx: () => this.ctx, bus: (c) => this.buses.get(c) ?? null,
      catGain: (c) => categoryGain(c, this.settings, cfg), listener: () => this.listener, enabled: () => this.unlocked && !this.muted,
    });
    this.backend = new ElementMusicBackend((id) => both(this.defs[id]?.src ?? ''), (id, g) => this.playJingle(id, g));
    this.director = new MusicDirector(cfg.music, cfg.duck, this.backend);
    this.ambience = new Ambience(cfg, () => this.synth, () => this.ctx, () => this.buses.get('ambience') ?? null, this.sfx);
    this.emitters = new EmitterSystem(cfg, this.sfx, () => this.ctx, () => this.buses.get('sfx') ?? null, () => this.listener);
    this.offWire = wireAudio(bus, this);
    this.offUnlock = this.bindUnlock();
    this.applyBuses();
  }

  /** First tap / key: browsers (iOS especially) only allow sound after a gesture. */
  private bindUnlock(): () => void {
    const evs = ['pointerdown', 'touchend', 'keydown', 'click'] as const;
    const go = () => this.unlock();
    for (const e of evs) window.addEventListener(e, go, { capture: true });
    return () => { for (const e of evs) window.removeEventListener(e, go, { capture: true }); };
  }

  unlock(): void {
    if (this.unlocked) return;
    const ctx = this.ctx ?? Howler.ctx ?? null;
    if (!ctx) return;
    this.unlocked = true;
    this.offUnlock();
    void ctx.resume().catch(() => undefined);
    const musicBus = this.buses.get('music');
    if (musicBus) this.backend.unlock(ctx, musicBus);
    this.refreshMusic();
    this.ambience.set(this.ambienceId());
  }

  applySettings(s: Settings): void {
    this.settings = { musicVolume: s.musicVolume, sfxVolume: s.sfxVolume };
    this.applyBuses();
  }

  private applyBuses(): void {
    if (!this.ctx) return;
    for (const [c, g] of this.buses) g.gain.setTargetAtTime(categoryGain(c, this.settings, this.cfg), this.ctx.currentTime, 0.03);
  }

  mute(m: boolean): void {
    this.muted = m;
    Howler.mute(m);
    this.backend.setPaused(m);
  }

  // ---- music ----

  /** SceneManager calls this after every go / push / pop. `replaced` = go (a fresh run of scenes: reset per-scene state). */
  setScenes(ids: readonly string[], regionId: string | null | undefined, replaced: boolean): void {
    const stack = ids.map((i) => (KIND[i] ?? i) as SceneKind);
    const top = stack[stack.length - 1] ?? 'none';
    if (replaced || top !== this.top) {
      this.inputs = { ...this.inputs, awareness: 0, chasing: false, arrested: replaced ? false : this.inputs.arrested };
      this.chaseHold = 0;
      this.wake = 0;
    }
    if (!stack.includes('duel') && !stack.includes('exterior')) this.inputs.boss = { active: false, phase: 1 };
    if (regionId) this.region = regionId;
    this.top = top;
    this.inputs = { ...this.inputs, stack, regionId: this.region };
    this.refreshMusic();
    this.ambience.set(this.ambienceId());
  }

  /** Called by SceneManager just before the next scene enters: silence the old scene's loose ends. */
  sceneLeaving(): void {
    this.sfx.stopAll();
    this.emitters.dispose();
    this.wake = 0;
  }

  setRegion(id: string): void {
    this.region = id;
    this.inputs = { ...this.inputs, regionId: id };
    this.refreshMusic();
    this.ambience.set(this.ambienceId());
  }

  setThreat(awareness: number, chasing: boolean): void {
    if (chasing) this.chaseHold = CHASE_HOLD;
    const a = Math.min(1, Math.max(0, awareness));
    if (Math.abs(a - this.inputs.awareness) < 0.02 && (chasing || this.chaseHold > 0) === this.inputs.chasing) return;
    this.inputs = { ...this.inputs, awareness: a, chasing: chasing || this.chaseHold > 0 };
    this.refreshMusic();
  }

  setWake(f: number): void {
    this.wake = f;
    const a = Math.min(1, Math.max(0, f));
    if (Math.abs(a - this.inputs.awareness) >= 0.02) {
      this.inputs = { ...this.inputs, awareness: a };
      this.refreshMusic();
    }
  }

  setBoss(active: boolean, phase: 1 | 2 | 3): void {
    this.inputs = { ...this.inputs, boss: { active, phase } };
    this.refreshMusic();
  }

  setArrested(on: boolean): void {
    this.inputs = { ...this.inputs, arrested: on };
    this.refreshMusic();
  }

  duck(source: string, on: boolean): void {
    if (on) this.ducks.add(source); else this.ducks.delete(source);
    this.inputs = { ...this.inputs, ducked: this.ducks.size > 0 };
    this.refreshMusic();
  }

  stinger(key: string): void {
    this.director.stinger(key);
  }

  private refreshMusic(): void {
    this.director.set(this.audition !== null ? { ...this.inputs, stack: [] } : this.inputs);
  }

  private ambienceId(): string | null {
    const a = this.cfg.ambience;
    const top = this.top;
    if (top === 'exterior') return a.regions[this.region ?? ''] ?? null;
    return a.scenes[top] ?? null;
  }

  private playJingle(id: string, gain: number): void {
    const h = this.jingles.get(id);
    if (!h || !this.unlocked || this.muted) return;
    const sid = h.play();
    h.volume(Math.min(1, gain * categoryGain('music', this.settings, this.cfg) * (this.defs[id]?.volume ?? 1) * 1.6), sid);
  }

  /** Gallery audition of any loop (legacy API). */
  playMusic(id: string): void {
    this.stopMusic();
    if (!this.defs[id]) return;
    const h = this.backend.start(id, 1);
    if (h === null) return;
    this.audition = h;
    this.backend.setGain(h, 1);
    this.refreshMusic();
  }

  stopMusic(): void {
    if (this.audition === null) return;
    this.backend.stop(this.audition);
    this.audition = null;
    this.refreshMusic();
  }

  // ---- sfx ----

  /** Play an audio.json sfx id, 'stinger.<key>', a raw sprite sample id or a jingle (gallery). */
  play(id: string, o: PlayOpts = {}): void {
    if (id.startsWith('stinger.')) return this.stinger(id.slice(8));
    if (this.sfx.play(id, o)) return;
    if (this.cfg.sfx[id]) return;
    if (SPRITE_IDS.has(id) && this.unlocked && !this.muted) {
      const sid = this.howlSprite.play(id);
      this.howlSprite.volume(this.settings.sfxVolume, sid);
    } else if (this.jingles.has(id)) this.playJingle(id, 1);
  }

  updateEmitters(dt: number, list: readonly EmitterInfo[]): void {
    if (this.unlocked && !this.muted) this.emitters.update(dt, list);
  }

  /** Every real frame (also while paused: music cross-fades stay smooth). */
  update(dt: number): void {
    if (this.chaseHold > 0) {
      this.chaseHold -= dt;
      if (this.chaseHold <= 0 && this.inputs.chasing) { this.inputs = { ...this.inputs, chasing: false }; this.refreshMusic(); }
    }
    this.director.update(dt);
    const period = heartbeatPeriod(this.wake, this.cfg.heartbeat);
    if (period > 0 && this.top === 'interior') {
      this.beatT += dt;
      if (this.beatT >= period) { this.beatT = 0; this.sfx.play('heartbeat'); }
    } else this.beatT = period;
  }

  /** Debug overlay line. */
  describe(): string {
    const s = this.director.state;
    return `${this.unlocked ? 'on' : 'locked'} · music ${s.base ?? '-'}${s.tension > 0 ? ' +tension' : ''} · amb ${this.ambience.current ?? '-'} · voices ${this.voices.count}/${this.cfg.voices.max}`;
  }

  dispose(): void {
    this.offWire();
    this.offUnlock();
    this.sfx.stopAll();
    this.emitters.dispose();
    this.ambience.dispose();
    this.director.dispose();
    this.backend.dispose();
  }
}
