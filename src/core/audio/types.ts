/** Shapes of data/audio.json (validated by config.ts). */

export type Category = 'music' | 'sfx' | 'ui' | 'ambience';
export const CATEGORIES: readonly Category[] = ['music', 'sfx', 'ui', 'ambience'];

export interface FilterDef { type: BiquadFilterType; f: number | [number, number]; q: number }
export interface RecipeLayer {
  /** t = oscillator tone, n = noise burst. */
  k: 't' | 'n';
  w: OscillatorType;
  /** Start offset, seconds. */
  t: number;
  d: number;
  g: number;
  /** Attack seconds. */
  a: number;
  /** Tone: start/end Hz. */
  f: [number, number];
  /** Tone: one note per entry, `step` seconds apart (replaces `f`). */
  notes: number[] | null;
  step: number;
  /** Vibrato [Hz, depth Hz]. */
  vib: [number, number] | null;
  fl: FilterDef | null;
}
export interface Recipe { layers: RecipeLayer[]; duration: number }

export interface SfxPart {
  /** One sample id or a list of variants (random pick). */
  sample: string[] | null;
  recipe: string | null;
  vol: number;
  delay: number;
  rate: [number, number];
}
export interface SfxDef {
  cat: Category;
  vol: number;
  /** 0 background (footsteps) .. 3 critical (never stolen). */
  pri: number;
  spatial: boolean;
  parts: SfxPart[];
  /** Longest part end, seconds (voice lifetime). */
  duration: number;
}

export interface TrackAssign { track: string | null; gain: number; rate: number; comment: string }
export interface BedLayer {
  k: 'bed' | 'hum' | 'event';
  c: 'white' | 'pink' | 'brown';
  w: OscillatorType;
  f: number[];
  fl: FilterDef | null;
  g: number;
  lfo: { hz: number; depth: number } | null;
  sfx: string | null;
  every: [number, number];
}

export interface AudioConfig {
  voices: { max: number; perIdMax: number; minGapMs: number };
  categories: Record<Category, number>;
  spatial: { refDist: number; maxDist: number; rolloff: number; panRange: number };
  duck: { gain: number; attackSec: number; releaseSec: number };
  footsteps: {
    tiptoeBelow: number;
    runAbove: number;
    gaits: Record<'tiptoe' | 'walk' | 'run', { vol: number; stride: number; rate: number }>;
    exterior: Record<string, string>;
    interior: Record<string, string>;
  };
  music: {
    fadeSec: number;
    chaseFadeSec: number;
    tensionFadeSec: number;
    silenceFadeSec: number;
    tension: { track: string; gain: number; from: number; full: number; baseDuck: number; comment: string };
    tracks: Record<string, TrackAssign>;
    stingers: Record<string, { track: string; comment: string }>;
  };
  ambience: { fadeSec: number; scenes: Record<string, string>; regions: Record<string, string>; beds: Record<string, BedLayer[]> };
  sfx: Record<string, SfxDef>;
  events: Record<string, string>;
  combat: {
    comboPitch: number[];
    hitKinds: Record<string, string>;
    abilities: Record<string, string>;
    telegraphKinds: Record<string, string>;
    bossTelegraphs: Record<string, string>;
  };
  emitters: Record<string, Record<string, unknown>>;
  heartbeat: { from: number; slowSec: number; fastSec: number };
  recipes: Record<string, Recipe>;
}
