/**
 * Adaptive music state machine. Pure: it decides WHICH tracks play at WHAT gain and cross-fades them over time; a
 * MusicBackend (musicBackend.ts) does the actual playing. Inputs are plain data, so every transition is unit-tested.
 *
 * Layers: one base track (title / region explore / interior / chase / duel / boss / summary / ...) that cross-fades to the
 * next base, plus a TENSION layer (a second, parallel track) whose gain follows the watchers' awareness.
 */
import type { AudioConfig, TrackAssign } from './types';

export type SceneKind = 'none' | 'home' | 'intro' | 'exterior' | 'interior' | 'duel' | 'summary' | 'draft' | 'ending' | 'credits' | 'gallery';

export interface MusicInputs {
  /** The scene stack, bottom first (a duel is pushed on the exterior, an interior too). */
  stack: SceneKind[];
  regionId: string | null;
  /** Highest watcher awareness 0..1 (or the sleeping kid's wake meter inside a house). */
  awareness: number;
  chasing: boolean;
  boss: { active: boolean; phase: 1 | 2 | 3 };
  arrested: boolean;
  /** Dialogue / riddle UI open: music ducks. */
  ducked: boolean;
}

export const IDLE_INPUTS: MusicInputs = { stack: [], regionId: null, awareness: 0, chasing: false, boss: { active: false, phase: 1 }, arrested: false, ducked: false };

export interface BaseChoice { key: string; assign: TrackAssign | null; fastFade: boolean }

/** Which base track should play for these inputs? `key` is the audio.json track key ('explore.r1_village', 'chase', ...). */
export function chooseBase(i: MusicInputs, tracks: Record<string, TrackAssign>): BaseChoice {
  const none: BaseChoice = { key: 'none', assign: null, fastFade: false };
  const pick = (key: string, fast = false): BaseChoice => {
    const a = tracks[key];
    return a && a.track ? { key, assign: a, fastFade: fast } : none;
  };
  if (i.arrested) return none;
  const top = i.stack[i.stack.length - 1] ?? 'none';
  if (i.boss.active && (top === 'duel' || top === 'exterior')) return pick(`boss.${i.boss.phase}`, true);
  switch (top) {
    case 'duel': return pick('duel', true);
    case 'interior': return pick('interior');
    case 'exterior': {
      if (i.chasing) return pick('chase', true);
      return pick(`explore.${i.regionId ?? ''}`) ;
    }
    case 'home': case 'gallery': return pick('title');
    case 'intro': return pick('intro');
    case 'summary': case 'draft': return pick('summary');
    case 'ending': return pick('ending');
    case 'credits': return pick('credits');
    default: return none;
  }
}

/** Tension layer gain 0..1 from awareness; off while chasing / dueling / boss (those tracks carry their own energy). */
export function tensionLevel(i: MusicInputs, t: AudioConfig['music']['tension']): number {
  const top = i.stack[i.stack.length - 1] ?? 'none';
  if (i.chasing || i.boss.active || i.arrested || (top !== 'exterior' && top !== 'interior')) return 0;
  const x = (i.awareness - t.from) / Math.max(0.001, t.full - t.from);
  return Math.min(1, Math.max(0, x));
}

export interface MusicBackend {
  /** Start `trackId` silent (gain 0) looping at `rate`; returns a handle used for the other calls. */
  start(trackId: string, rate: number): number | null;
  setGain(handle: number, gain: number): void;
  stop(handle: number): void;
  stinger(trackId: string, gain: number): void;
}

interface Layer { handle: number; trackId: string; key: string; gain: number; target: number; rate: number; peak: number; fadeSec: number }

/** `baseKey` when the backend had no free slot for the chosen track. */
const PENDING = 'pending';

const approach = (cur: number, target: number, step: number): number => (cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step));

export class MusicDirector {
  private layers: Layer[] = [];
  private inputs: MusicInputs = IDLE_INPUTS;
  private baseKey = 'none';
  private tensionLayer: Layer | null = null;
  private duckNow = 1;

  constructor(private cfg: AudioConfig['music'], private duckCfg: AudioConfig['duck'], private backend: MusicBackend) {}

  /** Current plan (tests and the debug overlay). */
  get state(): { baseKey: string; base: string | null; tension: number; duck: number; layers: { track: string; gain: number; target: number }[] } {
    const base = this.layers.find((l) => l.key === 'base' && l.target > 0);
    return { baseKey: this.baseKey, base: base?.trackId ?? null, tension: this.tensionLayer?.target ?? 0, duck: this.duckNow, layers: this.layers.map((l) => ({ track: l.trackId, gain: l.gain, target: l.target })) };
  }

  set(inputs: MusicInputs): void {
    this.inputs = inputs;
    this.plan();
  }

  stinger(key: string): void {
    const s = this.cfg.stingers[key];
    if (s) this.backend.stinger(s.track, 1);
  }

  private plan(): void {
    const i = this.inputs;
    const choice = chooseBase(i, this.cfg.tracks);
    const trackId = choice.assign?.track ?? null;
    const sameTrack = (l: Layer) => l.trackId === trackId && l.target > 0 && Math.abs(l.rate - (choice.assign?.rate ?? 1)) < 0.001;
    if (choice.key !== this.baseKey) {
      const keep = this.layers.find((l) => l.key === 'base' && sameTrack(l));
      this.baseKey = choice.key;
      // Same file under a new key (chase -> duel): keep playing, only retune its gain.
      if (keep) keep.peak = choice.assign!.gain;
      else {
        const fade = !choice.assign ? this.cfg.silenceFadeSec : choice.fastFade ? this.cfg.chaseFadeSec : this.cfg.fadeSec;
        for (const l of this.layers) if (l.key === 'base') { l.target = 0; l.fadeSec = fade; }
        // No free slot: leave the choice uncommitted so update() tries again.
        if (choice.assign && trackId && !this.spawn('base', trackId, choice.assign.rate, choice.assign.gain, fade) && !(this.evictFading() && this.spawn('base', trackId, choice.assign.rate, choice.assign.gain, fade))) this.baseKey = PENDING;
      }
    }
    // Tension layer.
    const t = tensionLevel(i, this.cfg.tension);
    const baseTrack = this.layers.find((l) => l.key === 'base' && l.target > 0)?.trackId;
    if (t > 0 && baseTrack !== this.cfg.tension.track) {
      if (!this.tensionLayer || this.tensionLayer.target === 0 && this.tensionLayer.gain === 0) {
        this.tensionLayer = this.spawn('tension', this.cfg.tension.track, 1, 0, this.cfg.tensionFadeSec);
      }
      if (this.tensionLayer) {
        this.tensionLayer.target = 1;
        this.tensionLayer.peak = this.cfg.tension.gain * t;
      }
    } else if (this.tensionLayer) {
      this.tensionLayer.target = 0;
      this.tensionLayer.fadeSec = this.cfg.tensionFadeSec;
    }
  }

  private spawn(key: string, trackId: string, rate: number, peak: number, fadeSec: number): Layer | null {
    const handle = this.backend.start(trackId, rate);
    if (handle === null) return null;
    const l: Layer = { handle, trackId, key, gain: 0, target: 1, rate, peak, fadeSec };
    this.layers.push(l);
    return l;
  }

  /** Cut the quietest layer that is already fading out, to free its slot. */
  private evictFading(): boolean {
    const [l] = this.layers.filter((x) => x.target === 0).sort((a, b) => a.gain * a.peak - b.gain * b.peak);
    if (!l) return false;
    this.backend.stop(l.handle);
    this.layers.splice(this.layers.indexOf(l), 1);
    if (l === this.tensionLayer) this.tensionLayer = null;
    return true;
  }

  /** Advance the cross-fades. Call every frame with the real (unpaused) dt. */
  update(dt: number): void {
    const tensionPresent = this.tensionLayer && this.tensionLayer.target > 0 ? this.cfg.tension.baseDuck : 1;
    const duckTarget = this.inputs.ducked ? this.duckCfg.gain : 1;
    this.duckNow = approach(this.duckNow, duckTarget, dt / (duckTarget < this.duckNow ? this.duckCfg.attackSec : this.duckCfg.releaseSec));
    for (const l of this.layers) {
      l.gain = approach(l.gain, l.target, dt / Math.max(0.05, l.fadeSec));
      const level = l.key === 'tension' ? l.peak : l.peak * (l.target > 0 ? tensionPresent : 1);
      this.backend.setGain(l.handle, l.gain * level * this.duckNow);
    }
    this.layers = this.layers.filter((l) => {
      if (l.target === 0 && l.gain <= 0) {
        this.backend.stop(l.handle);
        if (l === this.tensionLayer) this.tensionLayer = null;
        return false;
      }
      return true;
    });
    if (this.baseKey === PENDING) this.plan();
  }
  /** Scene teardown: stop everything immediately. */
  dispose(): void {
    for (const l of this.layers) this.backend.stop(l.handle);
    this.layers = [];
    this.tensionLayer = null;
    this.baseKey = 'none';
  }
}
