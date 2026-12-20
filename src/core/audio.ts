import { Howl, Howler } from 'howler';
import type { AudioDef } from './assets/types';
import type { EventBus } from './events';
import type { Settings } from './settings';

/** Howler wrapper keyed by asset ids from assets.json "audio". Music = any def with loop: true. */
export class AudioManager {
  private howls = new Map<string, Howl>();
  private music: { id: string; howl: Howl } | null = null;
  private sfxVol = 1;
  private musicVol = 1;

  constructor(
    private defs: Record<string, AudioDef>,
    private baseUrl: string,
    bus: EventBus,
  ) {
    bus.on('audio:play', ({ id }) => this.play(id));
  }

  applySettings(s: Settings): void {
    this.sfxVol = s.sfxVolume;
    this.musicVol = s.musicVolume;
    if (this.music) this.music.howl.volume(this.vol(this.music.id));
  }

  private vol(id: string): number {
    const d = this.defs[id];
    if (!d) return 0;
    return d.volume * (d.loop ? this.musicVol : this.sfxVol);
  }

  private get(id: string): Howl | null {
    const d = this.defs[id];
    if (!d) return null;
    let h = this.howls.get(id);
    if (!h) {
      h = new Howl({ src: [this.baseUrl + d.src], loop: d.loop, volume: this.vol(id), html5: d.loop });
      this.howls.set(id, h);
    }
    return h;
  }

  play(id: string): void {
    const h = this.get(id);
    if (!h) return;
    h.volume(this.vol(id));
    h.play();
  }

  playMusic(id: string): void {
    if (this.music?.id === id) return;
    this.music?.howl.fade(this.music.howl.volume(), 0, 400);
    const prev = this.music?.howl;
    if (prev) setTimeout(() => prev.stop(), 450);
    const h = this.get(id);
    if (!h) {
      this.music = null;
      return;
    }
    h.volume(0);
    h.play();
    h.fade(0, this.vol(id), 600);
    this.music = { id, howl: h };
  }

  stopMusic(): void {
    this.music?.howl.stop();
    this.music = null;
  }

  mute(m: boolean): void {
    Howler.mute(m);
  }
}
