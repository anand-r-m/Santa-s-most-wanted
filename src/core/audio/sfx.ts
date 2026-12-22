/** Plays audio.json "sfx" entries: samples through the Howler sprite, recipes through the synth, with voice cap + spatial pan/attenuation. */
import type { Howl } from 'howler';
import { finite, spatialize } from './mix';
import type { Synth } from './synth';
import type { AudioConfig, Category, SfxDef } from './types';
import type { VoicePool } from './voices';

export interface PlayOpts {
  /** World position for spatial entries. */
  at?: { x: number; z: number };
  /** Extra pitch multiplier (combo pitch). */
  rate?: number;
  vol?: number;
}

export interface SfxDeps {
  cfg: AudioConfig;
  voices: VoicePool;
  sprite: Howl;
  spriteIds: ReadonlySet<string>;
  jingles: Map<string, Howl>;
  synth: () => Synth | null;
  ctx: () => AudioContext | null;
  /** Bus node per category for synthesised sounds. */
  bus: (c: Category) => AudioNode | null;
  /** Current category gain (sprite plays apply it per call; synth uses the bus). */
  catGain: (c: Category) => number;
  listener: () => { x: number; z: number } | null;
  enabled: () => boolean;
}

const rnd = (r: [number, number]): number => r[0] + Math.random() * (r[1] - r[0]);
const now = (): number => performance.now() / 1000;

export class SfxPlayer {
  /** Every sound id played since reset (tests / debug overlay). */
  played = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(private d: SfxDeps) {}

  has(id: string): boolean {
    return !!this.d.cfg.sfx[id];
  }

  play(id: string, o: PlayOpts = {}): boolean {
    const def = this.d.cfg.sfx[id];
    if (!def || !this.d.enabled()) return false;
    let sp = { gain: 1, pan: 0 };
    if (def.spatial && o.at) {
      const l = this.d.listener();
      if (l) {
        const s = spatialize(l.x, l.z, o.at.x, o.at.z, this.d.cfg.spatial);
        if (s.gain < 0.015) return false;
        sp = { gain: s.gain, pan: s.pan };
      }
    }
    const stops: (() => void)[] = [];
    const voice = this.d.voices.acquire(id, def.pri, def.duration, now(), () => { for (const s of stops) s(); });
    if (!voice) return false;
    this.played++;
    const vol = finite(def.vol * (o.vol ?? 1) * sp.gain);
    for (const part of def.parts) {
      const rate = finite(rnd(part.rate) * (o.rate ?? 1), 1);
      const v = vol * part.vol;
      if (part.delay > 0) {
        const t = setTimeout(() => { this.timers.delete(t); this.part(def, part, v, rate, sp.pan, stops); }, part.delay * 1000);
        this.timers.add(t);
        stops.push(() => { clearTimeout(t); this.timers.delete(t); });
      } else this.part(def, part, v, rate, sp.pan, stops);
    }
    return true;
  }

  private part(def: SfxDef, part: SfxDef['parts'][number], vol: number, rate: number, pan: number, stops: (() => void)[]): void {
    if (part.sample) {
      const id = part.sample[Math.floor(Math.random() * part.sample.length)]!;
      const jingle = this.d.jingles.get(id);
      const howl = jingle ?? (this.d.spriteIds.has(id) ? this.d.sprite : null);
      if (!howl) return;
      const sid = jingle ? howl.play() : howl.play(id);
      howl.volume(Math.min(1, vol * this.d.catGain(def.cat)), sid);
      howl.rate(rate, sid);
      if (pan !== 0) howl.stereo(pan, sid);
      stops.push(() => howl.stop(sid));
    }
    if (part.recipe) {
      const synth = this.d.synth(), out = this.d.bus(def.cat), ctx = this.d.ctx();
      const r = this.d.cfg.recipes[part.recipe];
      if (!synth || !out || !ctx || !r) return;
      const p = synth.play(r, { gain: vol, rate, pan, out });
      stops.push(p.stop);
    }
  }

  /** Scene change: cut every voice and pending delayed part. */
  stopAll(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.d.voices.stopAll();
  }
}
