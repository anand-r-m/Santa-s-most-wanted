/** Pure mixing maths: category volumes, spatial pan/attenuation, footstep gaits. No Web Audio in here (unit-tested). */
import type { AudioConfig, Category } from './types';

export interface VolumeSettings { musicVolume: number; sfxVolume: number }

/** WebAudio throws on NaN / Infinity. */
export const finite = (n: number, fallback = 0): number => (Number.isFinite(n) ? n : fallback);

const clamp01 = (n: number): number => Math.min(1, Math.max(0, finite(n)));

/** Slider volume for a category: music -> Music slider; sfx, ui and ambience -> SFX slider. */
export function sliderFor(cat: Category, s: VolumeSettings): number {
  return clamp01(cat === 'music' ? s.musicVolume : s.sfxVolume);
}

/** Final gain of a category: slider x the data base gain (audio.json categories). */
export function categoryGain(cat: Category, s: VolumeSettings, cfg: Pick<AudioConfig, 'categories'>): number {
  return sliderFor(cat, s) * cfg.categories[cat];
}

/** Screen-space offset of a world point relative to the listener: +x is screen-right (camera yaw 45deg). */
export function screenOffset(dx: number, dz: number, yawDeg = 45): { x: number; y: number } {
  const yaw = (yawDeg * Math.PI) / 180;
  return { x: dx * Math.cos(yaw) - dz * Math.sin(yaw), y: -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) };
}

export interface Spatial { gain: number; pan: number; dist: number }

/** Distance attenuation + stereo pan of a source at (sx,sz) heard from (lx,lz). gain 0 beyond maxDist. */
export function spatialize(lx: number, lz: number, sx: number, sz: number, cfg: AudioConfig['spatial']): Spatial {
  const dx = sx - lx, dz = sz - lz;
  const dist = Math.hypot(dx, dz);
  if (!(dist < cfg.maxDist)) return { gain: 0, pan: 0, dist };
  const near = Math.max(dist, cfg.refDist);
  const inv = Math.pow(cfg.refDist / near, cfg.rolloff);
  const fade = Math.min(1, (cfg.maxDist - dist) / (cfg.maxDist * 0.3)); // ease to silence over the last 30%
  const pan = Math.max(-1, Math.min(1, screenOffset(dx, dz).x / cfg.panRange));
  return { gain: inv * fade, pan, dist };
}

export type Gait = 'tiptoe' | 'walk' | 'run';

export function gaitFor(speed: number, f: Pick<AudioConfig['footsteps'], 'tiptoeBelow' | 'runAbove'>): Gait {
  return speed < f.tiptoeBelow ? 'tiptoe' : speed > f.runAbove ? 'run' : 'walk';
}

/** Footstep accumulator: feed it distance moved; returns how many steps to play (usually 0 or 1). */
export class StrideCounter {
  private acc = 0;
  step(dist: number, stride: number): number {
    this.acc += dist;
    let n = 0;
    while (this.acc >= stride) { this.acc -= stride; n++; }
    return Math.min(n, 1);
  }
  reset(): void { this.acc = 0; }
}

/** Heartbeat period for a wake-meter fraction (0 = no beat). */
export function heartbeatPeriod(wake: number, h: AudioConfig['heartbeat']): number {
  if (wake < h.from) return 0;
  const t = (wake - h.from) / Math.max(0.0001, 1 - h.from);
  return h.slowSec + (h.fastSec - h.slowSec) * Math.min(1, t);
}
