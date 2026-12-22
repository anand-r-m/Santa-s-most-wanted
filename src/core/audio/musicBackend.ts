/**
 * Plays music loops through a pool of <audio> elements routed into the Web Audio graph (MediaElementAudioSourceNode).
 * Why not decode: a 4.7 min stereo loop is ~100 MB of PCM; streaming keeps memory flat. Why not element.volume: iOS ignores
 * it, but a GainNode works everywhere, so cross-fades behave on iPhone too. Elements are "unlocked" inside the first user
 * gesture (silent play) so later src swaps may play without another tap.
 */
import { finite } from './mix';
import type { MusicBackend } from './musicDirector';

const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const POOL = 4;

interface Slot { el: HTMLAudioElement; node: MediaElementAudioSourceNode; gain: GainNode; handle: number | null; primed: boolean }
interface Want { trackId: string; rate: number; gain: number; slot: Slot | null }

export class ElementMusicBackend implements MusicBackend {
  private slots: Slot[] = [];
  private wants = new Map<number, Want>();
  private next = 1;
  private ctx: AudioContext | null = null;
  private paused = false;

  constructor(private urls: (trackId: string) => string[], private stingerPlay: (id: string, gain: number) => void) {}

  /**
   * Call inside every user gesture with the shared context and the music bus node. The first call builds the slots (one
   * MediaElementSource per element, ever); later calls only retry elements that have not been allowed to play yet.
   */
  unlock(ctx: AudioContext, bus: AudioNode): void {
    if (!this.ctx) {
      this.ctx = ctx;
      for (let i = 0; i < POOL; i++) {
        const el = new Audio();
        el.crossOrigin = 'anonymous';
        el.preload = 'auto';
        el.src = SILENT;
        const node = ctx.createMediaElementSource(el);
        const gain = ctx.createGain();
        gain.gain.value = 0;
        node.connect(gain).connect(bus);
        this.slots.push({ el, node, gain, handle: null, primed: false });
      }
      for (const [h, w] of this.wants) this.attach(h, w);
    }
    for (const s of this.slots) if (!s.primed && (s.handle === null || s.el.paused)) this.play(s);
    this.resume();
  }

  private play(s: Slot): void {
    void s.el.play().then(() => {
      s.primed = true;
      if (this.paused && s.handle !== null) s.el.pause(); // unlocked while the game was paused
    }, () => undefined);
  }

  /** Restart active streams the system (or a refused play) left stopped. Does nothing while paused. */
  resume(): void {
    if (this.paused) return;
    for (const s of this.slots) if (s.handle !== null && s.el.paused) this.play(s);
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
    slot.el.playbackRate = finite(w.rate, 1);
    slot.el.currentTime = 0;
    if (!this.paused) this.play(slot);
    this.apply(w);
  }

  private apply(w: Want): void {
    if (w.slot && this.ctx) w.slot.gain.gain.setTargetAtTime(finite(w.gain), this.ctx.currentTime, 0.04);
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
    this.paused = p;
    if (!p) return this.resume();
    for (const s of this.slots) if (s.handle !== null) s.el.pause();
  }

  dispose(): void {
    for (const h of [...this.wants.keys()]) this.stop(h);
  }

  get activeCount(): number {
    return this.wants.size;
  }
}
