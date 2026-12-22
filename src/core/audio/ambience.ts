/** Ambience beds (wind, city hum, crickets, fire + clock, crowd murmur ...) synthesised live, cross-faded per scene/region. */
import type { SfxPlayer } from './sfx';
import type { Synth } from './synth';
import type { AudioConfig } from './types';

interface Active {
  id: string;
  group: GainNode;
  stops: (() => void)[];
  timers: Set<ReturnType<typeof setTimeout>>;
}

export class Ambience {
  private cur: Active | null = null;
  private fading: Active[] = [];

  constructor(private cfg: AudioConfig, private synth: () => Synth | null, private ctx: () => AudioContext | null, private out: () => AudioNode | null, private sfx: SfxPlayer) {}

  get current(): string | null {
    return this.cur?.id ?? null;
  }

  set(id: string | null): void {
    if (id === (this.cur?.id ?? null)) return;
    const ctx = this.ctx(), synth = this.synth(), out = this.out();
    if (this.cur) this.fadeOut(this.cur);
    this.cur = null;
    const layers = id ? this.cfg.ambience.beds[id] : null;
    if (!id || !layers || !ctx || !synth || !out) return;
    const group = ctx.createGain();
    group.gain.value = 0;
    group.gain.setTargetAtTime(1, ctx.currentTime, this.cfg.ambience.fadeSec / 3);
    group.connect(out);
    const a: Active = { id, group, stops: [], timers: new Set() };
    for (const l of layers) {
      if (l.k === 'event' && l.sfx) this.schedule(a, l.sfx, l.every, true);
      else a.stops.push(synth.bed(l, group).stop);
    }
    this.cur = a;
  }

  private schedule(a: Active, sfxId: string, every: [number, number], first: boolean): void {
    const wait = first ? Math.random() * every[1] * 0.5 + 0.4 : every[0] + Math.random() * (every[1] - every[0]);
    const t = setTimeout(() => {
      a.timers.delete(t);
      if (this.cur !== a) return;
      this.sfx.play(sfxId);
      this.schedule(a, sfxId, every, false);
    }, wait * 1000);
    a.timers.add(t);
  }

  private fadeOut(a: Active): void {
    const ctx = this.ctx();
    for (const t of a.timers) clearTimeout(t);
    a.timers.clear();
    if (!ctx) return this.kill(a);
    a.group.gain.setTargetAtTime(0, ctx.currentTime, this.cfg.ambience.fadeSec / 3);
    this.fading.push(a);
    setTimeout(() => { this.fading = this.fading.filter((f) => f !== a); this.kill(a); }, this.cfg.ambience.fadeSec * 1000 + 300);
  }

  private kill(a: Active): void {
    for (const s of a.stops) s();
    a.stops = [];
    a.group.disconnect();
  }

  /** Stop everything now (scene dispose / tests). */
  dispose(): void {
    if (this.cur) { for (const t of this.cur.timers) clearTimeout(t); this.kill(this.cur); this.cur = null; }
    for (const a of this.fading) this.kill(a);
    this.fading = [];
  }
}
