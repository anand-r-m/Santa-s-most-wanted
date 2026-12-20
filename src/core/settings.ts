import { V, type Json } from '../data/validate';
import type { SettingsPatch } from './events';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  pixelFilter: boolean;
  outline: boolean;
}

export interface CameraConfig {
  pitchDeg: number;
  yawDeg: number;
  viewHeight: number;
  viewHeightMobile: number;
  distance: number;
  followLerp: number;
}

export interface RenderConfig {
  maxDpr: number;
  pixelScaleDesktop: number;
  pixelScaleMobile: number;
  shadowMapSize: number;
  bloom: { strength: number; radius: number; threshold: number };
  snowCount: number;
  snowCountMobile: number;
}

export interface GameConfig {
  defaults: Settings;
  camera: CameraConfig;
  render: RenderConfig;
  debug: { flySpeed: number };
}

export function parseSettings(raw: Json, file = 'settings.json'): GameConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const d = v.obj(o.defaults, 'defaults');
  const c = v.obj(o.camera, 'camera');
  const r = v.obj(o.render, 'render');
  const b = v.obj(r.bloom, 'render.bloom');
  const dbg = v.obj(o.debug ?? {}, 'debug');
  return {
    defaults: {
      musicVolume: v.num(d.musicVolume, 'defaults.musicVolume', 0, 1),
      sfxVolume: v.num(d.sfxVolume, 'defaults.sfxVolume', 0, 1),
      pixelFilter: v.bool(d.pixelFilter, 'defaults.pixelFilter'),
      outline: v.bool(d.outline, 'defaults.outline'),
    },
    camera: {
      pitchDeg: v.num(c.pitchDeg, 'camera.pitchDeg', 10, 89),
      yawDeg: v.num(c.yawDeg, 'camera.yawDeg', -360, 360),
      viewHeight: v.num(c.viewHeight, 'camera.viewHeight', 1),
      viewHeightMobile: v.num(c.viewHeightMobile, 'camera.viewHeightMobile', 1),
      distance: v.num(c.distance, 'camera.distance', 1),
      followLerp: v.num(c.followLerp, 'camera.followLerp', 0),
    },
    render: {
      maxDpr: v.num(r.maxDpr, 'render.maxDpr', 0.5, 4),
      pixelScaleDesktop: v.num(r.pixelScaleDesktop, 'render.pixelScaleDesktop', 1, 8),
      pixelScaleMobile: v.num(r.pixelScaleMobile, 'render.pixelScaleMobile', 1, 8),
      shadowMapSize: v.num(r.shadowMapSize, 'render.shadowMapSize', 256, 8192),
      bloom: {
        strength: v.num(b.strength, 'render.bloom.strength', 0),
        radius: v.num(b.radius, 'render.bloom.radius', 0),
        threshold: v.num(b.threshold, 'render.bloom.threshold', 0),
      },
      snowCount: v.num(r.snowCount, 'render.snowCount', 0),
      snowCountMobile: v.num(r.snowCountMobile, 'render.snowCountMobile', 0),
    },
    debug: { flySpeed: v.optNum(dbg.flySpeed, 'debug.flySpeed', 10, 0) },
  };
}

/** Merge a patch into settings, clamping volumes. Pure. */
export function applySettingsPatch(s: Settings, p: SettingsPatch): Settings {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return {
    musicVolume: p.musicVolume !== undefined ? clamp(p.musicVolume) : s.musicVolume,
    sfxVolume: p.sfxVolume !== undefined ? clamp(p.sfxVolume) : s.sfxVolume,
    pixelFilter: p.pixelFilter ?? s.pixelFilter,
    outline: p.outline ?? s.outline,
  };
}

export function isMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}
