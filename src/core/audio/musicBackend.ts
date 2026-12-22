/**
 * Plays music loops through a pool of <audio> elements routed into the Web Audio graph (MediaElementAudioSourceNode).
 * Why not decode: a 4.7 min stereo loop is ~100 MB of PCM; streaming keeps memory flat. Why not element.volume: iOS ignores
 * it, but a GainNode works everywhere, so cross-fades behave on iPhone too. Elements are "unlocked" inside the first user
 * gesture (silent play) so later src swaps may play without another tap.
 */
import type { MusicBackend } from './musicDirector';

const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const POOL = 4;

interface Slot { el: HTMLAudioElement; node: MediaElementAudioSourceNode; gain: GainNode; handle: number | null }
interface Want { trackId: string; rate: number; gain: number; slot: Slot | null }

export class ElementMusicBackend implements MusicBackend {
  private slots: Slot[] = [];
  private wants = new Map<number, Want>();
  private next = 1;
  private ctx: AudioContext | null = null;

  constructor(private urls: (trackId: string) => string[], private stingerPlay: (id: string, gain: number) => void) {}

  /** Call inside the first user gesture with the shared context and the music bus node. */
  unlock(ctx: AudioContext, bus: AudioNode): void {
    if (this.ctx) return;
    this.ctx = ctx;
    for (let i = 0; i < POOL; i++) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.src = SILENT;
      void el.play().catch(() => undefined);
      const node = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      node.connect(gain).connect(bus);
      this.slots.push({ el, node, gain, handle: null });
    }
    for (const [h, w] of this.wants) this.attach(h, w);
  }

  private pick(urls: string[]): string {
    const probe = new Audio();
    for (const u of urls) {
      const ext = u.split('?')[0]!.split('.').pop();
      const type = ext === 'ogg' ? 'audio/ogg; codecs="vorbis"' : ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4';
      if (probe.canPlayType(type)) return u;
    }
    return urls[urls.length - 1]!;
  }

  private attach(handle: number, w: Want): void {
    const slot = this.slots.find((s) => s.handle === null);
    if (!slot || !this.ctx) return;
    slot.handle = handle;
    w.slot = slot;
    slot.gain.gain.value = 0;
    slot.el.loop = true;
    slot.el.src = this.pick(this.urls(w.trackId));
    slot.el.playbackRate = w.rate;
    slot.el.currentTime = 0;
    void slot.el.play().catch(() => undefined);
    this.apply(w);
  }

  private apply(w: Want): void {
    if (w.slot && this.ctx) w.slot.gain.gain.setTargetAtTime(w.gain, this.ctx.currentTime, 0.04);
  }

  start(trackId: string, rate: number): number | null {
    const h = this.next++;
    const w: Want = { trackId, rate, gain: 0, slot: null };
    this.wants.set(h, w);
    if (this.ctx) {
      this.attach(h, w);
      if (!w.slot) { this.wants.delete(h); return null; } // pool exhausted: the caller keeps the older layers
    }
    return h;
  }

  setGain(handle: number, gain: number): void {
    const w = this.wants.get(handle);
    if (!w) return;
    w.gain = gain;
    this.apply(w);
  }

  stop(handle: number): void {
    const w = this.wants.get(handle);
    this.wants.delete(handle);
    const s = w?.slot;
    if (!s) return;
    s.handle = null;
    s.gain.gain.value = 0;
    s.el.pause();
    s.el.src = SILENT; // release the stream (a removed src would error on some browsers)
  }

  stinger(trackId: string, gain: number): void {
    this.stingerPlay(trackId, gain);
  }

  /** Tab hidden / paused: freeze the streams. */
  setPaused(p: boolean): void {
    for (const s of this.slots) {
      if (s.handle === null) continue;
      if (p) s.el.pause();
      else void s.el.play().catch(() => undefined);
    }
  }

  dispose(): void {
    for (const h of [...this.wants.keys()]) this.stop(h);
  }

  get activeCount(): number {
    return this.wants.size;
  }
}
