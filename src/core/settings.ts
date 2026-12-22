import { V, type Json } from '../data/validate';
import { DIFFICULTY, isDifficulty, type DifficultyId } from '../systems/difficulty';
import type { SettingsPatch } from './events';
import type { PlayerConfig } from '../entities/playerConfig';
import type { UiText } from '../ui/uiText';
import type { AdaptiveConfig } from '../render/adaptiveDpr';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  outline: boolean;
  /** Accessibility: no camera shake. */
  reduceShake: boolean;
  /** Region-1 tutorial chips on/off (settings toggle "Show tutorial hints"). */
  showHints: boolean;
  difficulty: DifficultyId;
}

export interface CameraConfig {
  pitchDeg: number;
  yawDeg: number;
  viewHeight: number;
  viewHeightMobile: number;
  distance: number;
  followLerp: number;
  /** >1 zooms in (effective view height = viewHeight / zoom). */
  zoom: number;
}

export interface RenderConfig {
  maxDpr: number;
  /** Never render more pixels than this (big monitors): the canvas is scaled up. */
  maxPixels: number;
  /** Lower resolution on devices that can't keep up. */
  adaptive: AdaptiveConfig;
  shadowMapSize: number;
  /** cap on procedural emissive intensity (small lights) */
  glowMax: number;
  bloom: { strength: number; radius: number; threshold: number };
  snowCount: number;
  snowCountMobile: number;
}

export interface WorldConfig {
  /** Uniform scale on every character model (and its accessories), on top of each model's own `scale`. */
  characterScale: number;
}

export interface SettingsConfig {
  world: WorldConfig;
  defaults: Settings;
  camera: CameraConfig;
  render: RenderConfig;
  debug: { flySpeed: number };
  combat: { shakeStrength: number; hitStopScale: number };
}

export interface GameConfig extends SettingsConfig {
  player: PlayerConfig;
  text: UiText;
}

export function parseSettings(raw: Json, file = 'settings.json'): SettingsConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const d = v.obj(o.defaults, 'defaults');
  const c = v.obj(o.camera, 'camera');
  const r = v.obj(o.render, 'render');
  const b = v.obj(r.bloom, 'render.bloom');
  const ad = v.obj(r.adaptive, 'render.adaptive');
  const dbg = v.obj(o.debug ?? {}, 'debug');
  const w = v.obj(o.world ?? {}, 'world');
  const cm = v.obj(o.combat ?? {}, 'combat');
  return {
    world: { characterScale: v.optNum(w.characterScale, 'world.characterScale', 1, 0.05, 5) },
    defaults: {
      musicVolume: v.num(d.musicVolume, 'defaults.musicVolume', 0, 1),
      sfxVolume: v.num(d.sfxVolume, 'defaults.sfxVolume', 0, 1),
      outline: v.bool(d.outline, 'defaults.outline'),
      reduceShake: v.optBool(d.reduceShake, 'defaults.reduceShake', false),
      showHints: v.optBool(d.showHints, 'defaults.showHints', true),
      difficulty: DIFFICULTY.default,
    },
    camera: {
      pitchDeg: v.num(c.pitchDeg, 'camera.pitchDeg', 10, 89),
      yawDeg: v.num(c.yawDeg, 'camera.yawDeg', -360, 360),
      viewHeight: v.num(c.viewHeight, 'camera.viewHeight', 1),
      viewHeightMobile: v.num(c.viewHeightMobile, 'camera.viewHeightMobile', 1),
      distance: v.num(c.distance, 'camera.distance', 1),
      followLerp: v.num(c.followLerp, 'camera.followLerp', 0),
      zoom: v.optNum(c.zoom, 'camera.zoom', 1, 0.1, 10),
    },
    render: {
      maxDpr: v.num(r.maxDpr, 'render.maxDpr', 0.5, 4),
      maxPixels: v.num(r.maxPixels, 'render.maxPixels', 200000),
      adaptive: {
        minFps: v.num(ad.minFps, 'render.adaptive.minFps', 0, 60),
        windowSeconds: v.num(ad.windowSeconds, 'render.adaptive.windowSeconds', 0.5, 30),
        steps: v.arr(ad.steps, 'render.adaptive.steps').map((x, i) => v.num(x, `render.adaptive.steps[${i}]`, 0.25, 1)),
        gain: v.num(ad.gain, 'render.adaptive.gain', 1, 2),
        keepBelowFps: v.num(ad.keepBelowFps, 'render.adaptive.keepBelowFps', 0, 60),
        retrySeconds: v.num(ad.retrySeconds, 'render.adaptive.retrySeconds', 1),
      },
      shadowMapSize: v.num(r.shadowMapSize, 'render.shadowMapSize', 256, 8192),
      glowMax: v.optNum(r.glowMax, 'render.glowMax', 1, 0),
      bloom: {
        strength: v.num(b.strength, 'render.bloom.strength', 0),
        radius: v.num(b.radius, 'render.bloom.radius', 0),
        threshold: v.num(b.threshold, 'render.bloom.threshold', 0),
      },
      snowCount: v.num(r.snowCount, 'render.snowCount', 0),
      snowCountMobile: v.num(r.snowCountMobile, 'render.snowCountMobile', 0),
    },
    debug: { flySpeed: v.optNum(dbg.flySpeed, 'debug.flySpeed', 10, 0) },
    combat: { shakeStrength: v.optNum(cm.shakeStrength, 'combat.shakeStrength', 1, 0), hitStopScale: v.optNum(cm.hitStopScale, 'combat.hitStopScale', 1, 0) },
  };
}

/** Merge a patch into settings, clamping volumes. Pure. */
export function applySettingsPatch(s: Settings, p: SettingsPatch): Settings {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return {
    musicVolume: p.musicVolume !== undefined ? clamp(p.musicVolume) : s.musicVolume,
    sfxVolume: p.sfxVolume !== undefined ? clamp(p.sfxVolume) : s.sfxVolume,
    outline: p.outline ?? s.outline,
    reduceShake: p.reduceShake ?? s.reduceShake,
    showHints: p.showHints ?? s.showHints,
    difficulty: isDifficulty(p.difficulty) ? p.difficulty : s.difficulty,
  };
}

export function isMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}
