/**
 * Shared helpers for procedural low-poly factories. CONTRACT for every factory:
 *   type Factory = (params: Record<string, unknown>) => THREE.Object3D   (from core/assets/registry)
 *   - pivot at base centre (y = 0 is the ground), 1 unit = 1 m, facing +Z
 *   - colours only from PAL (palette.ts); materials via mat()/glow() so they are shared + flat-shaded
 *   - ≤ 2 materials + 1 emissive per prop; low poly (see STYLE.md tris budgets)
 *   - anything that animates: put the animated part in a child named "anim:<what>" and set
 *     root.userData.update = (dt: number, t: number) => void   (the scene calls it each frame)
 *   - read params with pNum/pStr/pColor so bad JSON never crashes
 */
import * as THREE from 'three';
import { PAL, type PalName } from './palette';

const matCache = new Map<string, THREE.Material>();

/** Shared flat-shaded Lambert. */
export function mat(color: number, opts: { transparent?: boolean; opacity?: number; side?: THREE.Side } = {}): THREE.MeshLambertMaterial {
  const key = `l:${color}:${opts.opacity ?? 1}:${opts.side ?? 0}`;
  let m = matCache.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: true, transparent: opts.transparent ?? (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide });
    matCache.set(key, m);
  }
  return m;
}

let glowMax = 1;
/** Global cap on procedural emissive intensity (settings.json render.glowMax). Set once at boot, before any model is built. */
export function setGlowCap(max: number): void {
  glowMax = max;
  matCache.clear();
}

/** Emissive material (blooms). Requested intensity is clamped to the global glow cap so small lights never wash out nearby models. */
export function glow(color: number, requested = 1.6): THREE.MeshLambertMaterial {
  const intensity = Math.min(requested, glowMax);
  const key = `g:${color}:${intensity}`;
  let m = matCache.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: intensity, flatShading: true });
    matCache.set(key, m);
  }
  return m;
}

/** Additive translucent material for detection cones / ground rings (danger cyan only). */
export function additive(color: number, opacity: number): THREE.MeshBasicMaterial {
  const key = `a:${color}:${opacity}`;
  let m = matCache.get(key) as THREE.MeshBasicMaterial | undefined;
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    matCache.set(key, m);
  }
  return m;
}

export function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const me = new THREE.Mesh(geo, m);
  me.position.set(x, y, z);
  me.castShadow = true;
  me.receiveShadow = true;
  return me;
}

/** Box whose bottom sits at y (not centred). */
export function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
}

/** Centred box with its own material on the +z face, as two meshes (a six-material box costs six draw calls). */
export function faceBox(w: number, h: number, d: number, edge: THREE.Material, face: THREE.Material): THREE.Group {
  const back = new THREE.BoxGeometry(w, h, d);
  const idx = Array.from(back.index!.array), front = back.groups[4]!;
  back.setIndex([...idx.slice(0, front.start), ...idx.slice(front.start + front.count)]);
  back.clearGroups();
  return group('board', mesh(back, edge), mesh(new THREE.PlaneGeometry(w, h), face, 0, 0, d / 2));
}

/** Cylinder whose bottom sits at y. */
export function cyl(rTop: number, rBot: number, h: number, m: THREE.Material, seg = 8, x = 0, y = 0, z = 0): THREE.Mesh {
  return mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), m, x, y + h / 2, z);
}

/** Cone whose bottom sits at y. */
export function cone(r: number, h: number, m: THREE.Material, seg = 8, x = 0, y = 0, z = 0): THREE.Mesh {
  return mesh(new THREE.ConeGeometry(r, h, seg), m, x, y + h / 2, z);
}

/** Low-poly sphere centred at (x,y,z). */
export function ball(r: number, m: THREE.Material, x = 0, y = 0, z = 0, detail = 1): THREE.Mesh {
  return mesh(new THREE.IcosahedronGeometry(r, detail), m, x, y, z);
}

export function group(name: string, ...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  if (children.length) g.add(...children);
  return g;
}

export function pNum(p: Record<string, unknown>, k: string, d: number): number {
  const v = p[k];
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}

export function pStr(p: Record<string, unknown>, k: string, d: string): string {
  const v = p[k];
  return typeof v === 'string' ? v : d;
}

/** Colour param: a PAL name ("magenta") or "#rrggbb"; falls back to d. */
export function pColor(p: Record<string, unknown>, k: string, d: number): number {
  const v = p[k];
  if (typeof v === 'string') {
    if (v in PAL) return PAL[v as PalName];
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return parseInt(v.slice(1), 16);
  }
  return d;
}

/** Register a per-frame animation on a factory root. */
export function animate(root: THREE.Object3D, fn: (dt: number, t: number) => void): void {
  const prev = root.userData.update as ((dt: number, t: number) => void) | undefined;
  root.userData.update = prev ? (dt: number, t: number) => { prev(dt, t); fn(dt, t); } : fn;
}

export { PAL };
