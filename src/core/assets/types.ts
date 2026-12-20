export const ANIM_NAMES = ['idle', 'walk', 'run', 'attack', 'hit', 'stunned', 'celebrate'] as const;
export type AnimName = (typeof ANIM_NAMES)[number];

export interface AttachDef {
  /** Procedural factory id (render/procedural). */
  factory: string;
  /** Bone/node name to parent to; falls back to the model root. */
  bone?: string;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: number;
  params?: Record<string, unknown>;
}

export interface FallbackDef {
  shape: 'box' | 'capsule' | 'cone' | 'sphere' | 'cylinder';
  color: string;
  size: [number, number, number];
}

export interface EmissiveDef {
  color: string;
  intensity: number;
}

export interface ModelDef {
  src?: string;
  factory?: string;
  params: Record<string, unknown>;
  scale: number;
  /** x/z multiplier on top of `scale` (chubbier body at the same height). Default 1. */
  girth: number;
  rotY: number;
  yOffset: number;
  /** material name → colour. "*" = every material without its own entry. */
  tints: Record<string, string>;
  /** material name → emissive (windows, lamps). */
  emissive: Record<string, EmissiveDef>;
  anims: Partial<Record<AnimName, string>>;
  attach: AttachDef[];
  /** nodes to hide by name (e.g. unwanted accessories in a pack model). */
  hide: string[];
  fallback?: FallbackDef;
  /** Recentre a GLB so its footprint centre is at x=z=0 and its base at y=0 (default: true except characters). */
  center: boolean;
  tags: string[];
  label?: string;
}

export interface AudioDef {
  src: string;
  volume: number;
  loop: boolean;
}

export interface VfxDef {
  src: string;
}

export interface AssetsData {
  models: Record<string, ModelDef>;
  audio: Record<string, AudioDef>;
  vfx: Record<string, VfxDef>;
}

export type Resolution = 'glb' | 'factory' | 'fallback' | 'missing';
