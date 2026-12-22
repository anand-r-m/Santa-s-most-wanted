/**
 * Tiny WebAudio synth: plays the data-driven recipes (audio.json "recipes") and builds looping ambience beds.
 * Used for every sound that has no CC0 file (whooshes, blips, drums, crickets, ...).
 */
import type { BedLayer, FilterDef, Recipe, RecipeLayer } from './types';

export interface PlayOpts {
  gain: number;
  /** Pitch + speed multiplier. */
  rate: number;
  pan: number;
  out: AudioNode;
  /** AudioContext time to start at (default now). */
  when?: number;
}

const lerpf = (f: number | [number, number], i: 0 | 1): number => (typeof f === 'number' ? f : f[i]);

export class Synth {
  private noise: Partial<Record<'white' | 'pink' | 'brown', AudioBuffer>> = {};

  constructor(private ctx: AudioContext) {}

  private buffer(kind: 'white' | 'pink' | 'brown'): AudioBuffer {
    const cached = this.noise[kind];
    if (cached) return cached;
    const len = Math.floor(this.ctx.sampleRate * 3);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w;
      else if (kind === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.25;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    }
    this.noise[kind] = buf;
    return buf;
  }

  private filterNode(fd: FilterDef, t0: number, dur: number, rate: number): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = fd.type;
    f.Q.value = fd.q;
    const a = lerpf(fd.f, 0) * rate, b = lerpf(fd.f, 1) * rate;
    f.frequency.setValueAtTime(Math.max(20, a), t0);
    if (a !== b) f.frequency.exponentialRampToValueAtTime(Math.max(20, b), t0 + dur);
    return f;
  }

  /** Play a recipe once. Returns its end time (AudioContext seconds) and a cancel function. */
  play(r: Recipe, o: PlayOpts): { end: number; stop: () => void } {
    const ctx = this.ctx;
    const t0 = o.when ?? ctx.currentTime;
    const voice = ctx.createGain();
    voice.gain.value = o.gain;
    let tail: AudioNode = voice;
    let panner: StereoPannerNode | null = null;
    if (ctx.createStereoPanner) {
      panner = ctx.createStereoPanner();
      panner.pan.value = o.pan;
      voice.connect(panner);
      tail = panner;
    }
    tail.connect(o.out);
    const sources: AudioScheduledSourceNode[] = [];
    let end = t0;
    for (const l of r.layers) end = Math.max(end, this.layer(l, t0, o.rate, voice, sources));
    const stopAt = end + 0.05;
    const last = sources[sources.length - 1];
    const cleanup = () => { voice.disconnect(); panner?.disconnect(); };
    if (last) last.onended = cleanup; else cleanup();
    for (const s of sources) s.stop(stopAt);
    return {
      end: stopAt,
      stop: () => { for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } } cleanup(); },
    };
  }

  private layer(l: RecipeLayer, t0: number, rate: number, dest: AudioNode, sources: AudioScheduledSourceNode[]): number {
    const ctx = this.ctx;
    const count = l.k === 't' && l.notes ? l.notes.length : 1;
    let end = 0;
    for (let n = 0; n < count; n++) {
      const start = t0 + (l.t + n * l.step) / rate;
      const dur = l.d / rate;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(l.g, start + Math.min(l.a / rate, dur * 0.9));
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      let head: AudioNode = env;
      if (l.fl) { const f = this.filterNode(l.fl, start, dur, rate); f.connect(env); head = f; }
      env.connect(dest);
      let src: AudioScheduledSourceNode;
      if (l.k === 't') {
        const osc = ctx.createOscillator();
        osc.type = l.w;
        const f0 = (l.notes ? l.notes[n]! : l.f[0]) * rate, f1 = (l.notes ? l.notes[n]! : l.f[1]) * rate;
        osc.frequency.setValueAtTime(f0, start);
        if (f0 !== f1) osc.frequency.exponentialRampToValueAtTime(f1, start + dur);
        if (l.vib) {
          const lfo = ctx.createOscillator(), amp = ctx.createGain();
          lfo.frequency.value = l.vib[0];
          amp.gain.value = l.vib[1];
          lfo.connect(amp).connect(osc.frequency);
          lfo.start(start);
          lfo.stop(start + dur + 0.05);
        }
        osc.connect(head);
        src = osc;
      } else {
        const b = ctx.createBufferSource();
        b.buffer = this.buffer('white');
        b.loop = true;
        b.connect(head);
        src = b;
      }
      if (l.k === 'n') (src as AudioBufferSourceNode).start(start, Math.random() * 2); else src.start(start);
      sources.push(src);
      end = Math.max(end, start + dur - t0);
    }
    return t0 + end;
  }

  /** A looping ambience layer (noise bed or oscillator hum) with an optional slow LFO on its volume. */
  bed(l: BedLayer, out: AudioNode): { stop: () => void } {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const depth = l.lfo?.depth ?? 0;
    g.gain.value = l.g * (1 - depth * 0.5);
    const stoppers: (() => void)[] = [];
    let head: AudioNode = g;
    if (l.fl) { const f = this.filterNode(l.fl, ctx.currentTime, 1, 1); f.connect(g); head = f; }
    if (l.k === 'bed') {
      const b = ctx.createBufferSource();
      b.buffer = this.buffer(l.c);
      b.loop = true;
      b.connect(head);
      b.start(0, Math.random() * 2);
      stoppers.push(() => b.stop());
    } else {
      for (const f of l.f) {
        const osc = ctx.createOscillator();
        osc.type = l.w;
        osc.frequency.value = f;
        osc.connect(head);
        osc.start();
        stoppers.push(() => osc.stop());
      }
    }
    if (l.lfo) {
      const lfo = ctx.createOscillator(), amp = ctx.createGain();
      lfo.frequency.value = l.lfo.hz;
      amp.gain.value = l.g * depth * 0.5;
      lfo.connect(amp).connect(g.gain);
      lfo.start();
      stoppers.push(() => lfo.stop());
    }
    g.connect(out);
    return { stop: () => { for (const s of stoppers) { try { s(); } catch { /* stopped */ } } g.disconnect(); } };
  }
}
