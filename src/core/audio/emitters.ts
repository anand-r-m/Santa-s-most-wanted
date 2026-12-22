/**
 * Spatial enemy sound: footsteps, radio chatter, the YouTuber's camera beeps and the drone's rotor hum. The exterior's
 * stealth loop reports every enemy each frame; sounds pan + fade by distance from Santa so threats are audible off-screen.
 */
import { spatialize, StrideCounter } from './mix';
import type { SfxPlayer } from './sfx';
import type { AudioConfig } from './types';

export interface EmitterInfo {
  id: string;
  /** Enemy kind from enemies.json: chaser / streamer / trap / drone / aunty. */
  kind: string;
  x: number;
  z: number;
  state: string;
  active: boolean;
}

interface Rec {
  lastX: number;
  lastZ: number;
  stride: StrideCounter;
  chatter: number;
  beep: number;
  hum: { gain: GainNode; pan: StereoPannerNode | null; stop: () => void } | null;
  seen: boolean;
}

const rnd = (r: [number, number]): number => r[0] + Math.random() * (r[1] - r[0]);

export class EmitterSystem {
  private recs = new Map<string, Rec>();

  constructor(
    private cfg: AudioConfig,
    private sfx: SfxPlayer,
    private ctx: () => AudioContext | null,
    private out: () => AudioNode | null,
    private listener: () => { x: number; z: number } | null,
  ) {}

  update(dt: number, list: readonly EmitterInfo[]): void {
    for (const r of this.recs.values()) r.seen = false;
    const l = this.listener();
    for (const e of list) {
      const def = this.cfg.emitters[e.kind];
      if (!def) continue;
      let r = this.recs.get(e.id);
      if (!r) {
        r = { lastX: e.x, lastZ: e.z, stride: new StrideCounter(), chatter: rnd([2, 6]), beep: 0, hum: null, seen: true };
        this.recs.set(e.id, r);
      }
      r.seen = true;
      const dist = Math.hypot(e.x - r.lastX, e.z - r.lastZ);
      r.lastX = e.x;
      r.lastZ = e.z;
      const at = { x: e.x, z: e.z };
      if (!e.active) { this.dropHum(r); continue; }
      const stepId = def.step as string | undefined;
      if (stepId && dist > 0.001 && dist < 1 && r.stride.step(dist, (def.stride as number | undefined) ?? 1.2)) this.sfx.play(stepId, { at });
      const chatter = def.chatter as string | undefined;
      if (chatter && e.state !== 'inactive') {
        r.chatter -= dt;
        if (r.chatter <= 0) {
          r.chatter = rnd((def.chatterEvery as [number, number] | undefined) ?? [5, 11]) * (e.state === 'chase' ? 0.5 : 1);
          this.sfx.play(chatter, { at });
        }
      }
      const beep = def.beep as string | undefined;
      if (beep) {
        r.beep -= dt;
        if (e.state === 'film' && r.beep <= 0) {
          r.beep = (def.beepEvery as number | undefined) ?? 0.9;
          this.sfx.play(beep, { at });
        }
      }
      const hum = def.hum as { f: [number, number]; g: number } | undefined;
      if (hum) this.humStep(r, hum, e, l);
    }
    for (const [id, r] of this.recs) {
      if (!r.seen) { this.dropHum(r); this.recs.delete(id); }
    }
  }

  private humStep(r: Rec, hum: { f: [number, number]; g: number }, e: EmitterInfo, l: { x: number; z: number } | null): void {
    const ctx = this.ctx(), out = this.out();
    if (!ctx || !out) return;
    if (!r.hum) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const oscs = hum.f.map((f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); return o; });
      const lfo = ctx.createOscillator(), lfoAmp = ctx.createGain();
      lfo.frequency.value = 13;
      lfoAmp.gain.value = hum.g * 0.25;
      lfo.connect(lfoAmp).connect(gain.gain);
      lfo.start();
      lp.connect(gain);
      let pan: StereoPannerNode | null = null;
      if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); gain.connect(pan).connect(out); } else gain.connect(out);
      r.hum = { gain, pan, stop: () => { for (const o of [...oscs, lfo]) { try { o.stop(); } catch { /* stopped */ } } gain.disconnect(); pan?.disconnect(); } };
    }
    const s = l ? spatialize(l.x, l.z, e.x, e.z, this.cfg.spatial) : { gain: 1, pan: 0 };
    r.hum.gain.gain.setTargetAtTime(hum.g * 0.75 * s.gain, ctx.currentTime, 0.1);
    if (r.hum.pan) r.hum.pan.pan.setTargetAtTime(s.pan, ctx.currentTime, 0.1);
  }

  private dropHum(r: Rec): void {
    r.hum?.stop();
    r.hum = null;
  }

  /** Scene change. */
  dispose(): void {
    for (const r of this.recs.values()) this.dropHum(r);
    this.recs.clear();
  }

  get count(): number {
    return this.recs.size;
  }
}
