import * as THREE from 'three';
import { V, type Json } from '../data/validate';

export interface LightingPreset {
  background: string;
  exposure: number;
  fog?: { color: string; near: number; far: number };
  hemi: { sky: string; ground: string; intensity: number };
  moon: { color: string; intensity: number; dir: [number, number, number]; shadow: boolean };
  fill: { color: string; intensity: number };
  window: { color: string; intensity: number };
  snow: boolean;
  /** 'neutral' = Khronos neutral tone mapping (soft cap on highlights, colours below ~0.8 untouched). Default none. */
  toneMapping: 'none' | 'neutral';
}

export function parseLighting(raw: Json, file = 'lighting.json'): Record<string, LightingPreset> {
  const v = new V(file);
  const tone = (x: Json, p: string): LightingPreset['toneMapping'] => {
    const s = v.optStr(x, p) ?? 'none';
    if (s !== 'none' && s !== 'neutral') v.fail(p, 'must be "none" or "neutral"');
    return s as LightingPreset['toneMapping'];
  };
  const out: Record<string, LightingPreset> = {};
  for (const [id, r] of Object.entries(v.obj(raw, '$'))) {
    if (id.startsWith('_')) continue;
    const o = v.obj(r, id);
    const h = v.obj(o.hemi, `${id}.hemi`);
    const m = v.obj(o.moon, `${id}.moon`);
    const f = v.obj(o.fill, `${id}.fill`);
    const w = v.obj(o.window, `${id}.window`);
    let fog: LightingPreset['fog'];
    if (o.fog !== undefined) {
      const fo = v.obj(o.fog, `${id}.fog`);
      fog = { color: v.color(fo.color, `${id}.fog.color`), near: v.num(fo.near, `${id}.fog.near`), far: v.num(fo.far, `${id}.fog.far`) };
      if (fog.far <= fog.near) v.fail(`${id}.fog`, 'far must be > near');
    }
    out[id] = {
      background: v.color(o.background, `${id}.background`),
      exposure: v.optNum(o.exposure, `${id}.exposure`, 1, 0),
      fog,
      hemi: { sky: v.color(h.sky, `${id}.hemi.sky`), ground: v.color(h.ground, `${id}.hemi.ground`), intensity: v.num(h.intensity, `${id}.hemi.intensity`, 0) },
      moon: {
        color: v.color(m.color, `${id}.moon.color`),
        intensity: v.num(m.intensity, `${id}.moon.intensity`, 0),
        dir: v.vec3(m.dir, `${id}.moon.dir`),
        shadow: v.optBool(m.shadow, `${id}.moon.shadow`, false),
      },
      fill: { color: v.color(f.color, `${id}.fill.color`), intensity: v.num(f.intensity, `${id}.fill.intensity`, 0) },
      window: { color: v.color(w.color, `${id}.window.color`), intensity: v.num(w.intensity, `${id}.window.intensity`, 0) },
      snow: v.optBool(o.snow, `${id}.snow`, false),
      toneMapping: tone(o.toneMapping, `${id}.toneMapping`),
    };
  }
  return out;
}

export interface LightRig {
  group: THREE.Group;
  moon: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fill: THREE.AmbientLight;
  /** Moon offset from the focus point; mutate (e.g. dawn) and follow() picks it up. */
  dir: THREE.Vector3;
  /** Keep the shadow frustum centred on the focus point. */
  follow(target: THREE.Vector3): void;
}

/** Apply a preset to a scene: background, fog, hemi + moon (only shadow caster) + a weak warm fill. */
export function applyLighting(
  scene: THREE.Scene,
  p: LightingPreset,
  opts: { camDistance: number; shadows: boolean; shadowMapSize: number; shadowExtent?: number },
): LightRig {
  scene.background = new THREE.Color(p.background);
  scene.fog = p.fog ? new THREE.Fog(p.fog.color, opts.camDistance + p.fog.near, opts.camDistance + p.fog.far) : null;
  const g = new THREE.Group();
  g.name = 'lighting';
  const k = p.exposure;
  const hemi = new THREE.HemisphereLight(p.hemi.sky, p.hemi.ground, p.hemi.intensity * k);
  g.add(hemi);
  const fill = new THREE.AmbientLight(p.fill.color, p.fill.intensity * k);
  g.add(fill);
  const moon = new THREE.DirectionalLight(p.moon.color, p.moon.intensity * k);
  const dir = new THREE.Vector3(...p.moon.dir).normalize().multiplyScalar(30);
  moon.position.copy(dir);
  const castShadow = p.moon.shadow && opts.shadows;
  moon.castShadow = castShadow;
  if (castShadow) {
    const e = opts.shadowExtent ?? 22;
    moon.shadow.mapSize.set(opts.shadowMapSize, opts.shadowMapSize);
    Object.assign(moon.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 80 });
    moon.shadow.bias = -0.0005;
    moon.shadow.normalBias = 0.03;
  }
  g.add(moon, moon.target);
  scene.add(g);
  return {
    group: g,
    moon,
    hemi,
    fill,
    dir,
    follow(t) {
      moon.target.position.copy(t);
      moon.position.copy(t).add(dir);
    },
  };
}
