/** data/scenes/home.json: the 3D scene behind the home menu (cabin pieces, props, trees, camera drift). Pure parse + layout maths. */
import { V, type Json } from '../data/validate';
import { seededRng } from '../core/rng';
import homeJson from '../data/scenes/home.json';

type V3 = [number, number, number];

export interface PieceDef { model: string; pos: V3; rotY: number }
export interface PropDef { model: string; pos: V3; rotY: number; scale: number }
export interface RingDef { x: number; z: number; rx: number; rz: number; n: number }

export interface HomeConfig {
  lighting: string;
  camera: { fov: number; radius: number; height: number; baseAngleDeg: number; driftDeg: number; periodSeconds: number; push: number; target: V3; shift: { desktop: number; mobile: number } };
  bloom: number;
  ground: { radius: number; color: string; path: { color: string; from: [number, number]; to: [number, number]; width: number } };
  cabin: {
    unit: number; pos: V3; pieces: PieceDef[];
    windowGlow: { pos: V3; size: [number, number] }[];
    doorLight: { pos: V3; intensity: number; distance: number };
    wreath: PropDef;
    smoke: { pos: V3; count: number; rise: number; size: number; seconds: number };
    stringLights: { from: V3; to: V3; count: number; sag: number; colors: string[]; size: number };
  };
  props: PropDef[];
  sled: PropDef & { reindeer: PropDef };
  poster: { tree: string; pos: V3; treeScale: number; model: string; offset: V3; rotY: number; scale: number };
  santa: { pos: V3; rotY: number; scale: number };
  trees: { models: string[]; count: number; seed: string; scale: [number, number]; rings: RingDef[]; keepClear: Omit<RingDef, 'n'>[] };
  takeoff: { seconds: number; fadeFrom: number; rise: number; drift: V3 };
}

export function parseHome(raw: Json, file = 'scenes/home.json'): HomeConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const prop = (x: Json, p: string): PropDef => {
    const d = v.obj(x, p);
    return { model: v.str(d.model, `${p}.model`), pos: v.vec3(d.pos, `${p}.pos`), rotY: v.optNum(d.rotY, `${p}.rotY`, 0), scale: v.optNum(d.scale, `${p}.scale`, 1, 0.01) };
  };
  const cam = v.obj(o.camera, 'camera');
  const sh = v.obj(cam.shift, 'camera.shift');
  const gr = v.obj(o.ground, 'ground');
  const pa = v.obj(gr.path, 'ground.path');
  const cb = v.obj(o.cabin, 'cabin');
  const dl = v.obj(cb.doorLight, 'cabin.doorLight');
  const sm = v.obj(cb.smoke, 'cabin.smoke');
  const sl = v.obj(cb.stringLights, 'cabin.stringLights');
  const sled = v.obj(o.sled, 'sled');
  const po = v.obj(o.poster, 'poster');
  const sa = v.obj(o.santa, 'santa');
  const tr = v.obj(o.trees, 'trees');
  const ring = (x: Json, p: string): RingDef => {
    const d = v.obj(x, p);
    return { x: v.num(d.x, `${p}.x`), z: v.num(d.z, `${p}.z`), rx: v.num(d.rx, `${p}.rx`, 0.1), rz: v.num(d.rz, `${p}.rz`, 0.1), n: v.optNum(d.n, `${p}.n`, 0, 0) };
  };
  const to = v.obj(o.takeoff, 'takeoff');
  return {
    lighting: v.str(o.lighting, 'lighting'),
    camera: {
      fov: v.num(cam.fov, 'camera.fov', 10, 90), radius: v.num(cam.radius, 'camera.radius', 1), height: v.num(cam.height, 'camera.height'),
      baseAngleDeg: v.num(cam.baseAngleDeg, 'camera.baseAngleDeg'), driftDeg: v.num(cam.driftDeg, 'camera.driftDeg', 0), periodSeconds: v.num(cam.periodSeconds, 'camera.periodSeconds', 5),
      push: v.num(cam.push, 'camera.push', 0), target: v.vec3(cam.target, 'camera.target'),
      shift: { desktop: v.num(sh.desktop, 'camera.shift.desktop', 0, 0.45), mobile: v.num(sh.mobile, 'camera.shift.mobile', 0, 0.45) },
    },
    bloom: v.num(o.bloom, 'bloom', 0),
    ground: { radius: v.num(gr.radius, 'ground.radius', 5), color: v.color(gr.color, 'ground.color'), path: { color: v.color(pa.color, 'ground.path.color'), from: v.vec2(pa.from, 'ground.path.from'), to: v.vec2(pa.to, 'ground.path.to'), width: v.num(pa.width, 'ground.path.width', 0.1) } },
    cabin: {
      unit: v.num(cb.unit, 'cabin.unit', 0.5), pos: v.vec3(cb.pos, 'cabin.pos'),
      pieces: v.arr(cb.pieces, 'cabin.pieces').map((x, i) => {
        const d = v.obj(x, `cabin.pieces[${i}]`);
        return { model: v.str(d.model, `cabin.pieces[${i}].model`), pos: v.vec3(d.pos, `cabin.pieces[${i}].pos`), rotY: v.optNum(d.rotY, `cabin.pieces[${i}].rotY`, 0) };
      }),
      windowGlow: v.arr(cb.windowGlow, 'cabin.windowGlow').map((x, i) => {
        const d = v.obj(x, `cabin.windowGlow[${i}]`);
        return { pos: v.vec3(d.pos, `cabin.windowGlow[${i}].pos`), size: v.vec2(d.size, `cabin.windowGlow[${i}].size`) };
      }),
      doorLight: { pos: v.vec3(dl.pos, 'cabin.doorLight.pos'), intensity: v.num(dl.intensity, 'cabin.doorLight.intensity', 0), distance: v.num(dl.distance, 'cabin.doorLight.distance', 1) },
      wreath: prop(cb.wreath, 'cabin.wreath'),
      smoke: { pos: v.vec3(sm.pos, 'cabin.smoke.pos'), count: v.num(sm.count, 'cabin.smoke.count', 1, 64), rise: v.num(sm.rise, 'cabin.smoke.rise', 0.1), size: v.num(sm.size, 'cabin.smoke.size', 0.1), seconds: v.num(sm.seconds, 'cabin.smoke.seconds', 0.5) },
      stringLights: {
        from: v.vec3(sl.from, 'cabin.stringLights.from'), to: v.vec3(sl.to, 'cabin.stringLights.to'), count: v.num(sl.count, 'cabin.stringLights.count', 2, 64), sag: v.num(sl.sag, 'cabin.stringLights.sag', 0),
        colors: v.arr(sl.colors, 'cabin.stringLights.colors').map((c, i) => v.color(c, `cabin.stringLights.colors[${i}]`)), size: v.num(sl.size, 'cabin.stringLights.size', 0.01),
      },
    },
    props: v.arr(o.props, 'props').map((p, i) => prop(p, `props[${i}]`)),
    sled: { ...prop(sled, 'sled'), reindeer: prop(sled.reindeer, 'sled.reindeer') },
    poster: { tree: v.str(po.tree, 'poster.tree'), pos: v.vec3(po.pos, 'poster.pos'), treeScale: v.optNum(po.treeScale, 'poster.treeScale', 1, 0.1), model: v.str(po.model, 'poster.model'), offset: v.vec3(po.offset, 'poster.offset'), rotY: v.optNum(po.rotY, 'poster.rotY', 0), scale: v.optNum(po.scale, 'poster.scale', 1, 0.1) },
    santa: { pos: v.vec3(sa.pos, 'santa.pos'), rotY: v.optNum(sa.rotY, 'santa.rotY', 0), scale: v.optNum(sa.scale, 'santa.scale', 1, 0.1) },
    trees: {
      models: v.arr(tr.models, 'trees.models').map((m, i) => v.str(m, `trees.models[${i}]`)), count: v.num(tr.count, 'trees.count', 0), seed: v.str(tr.seed, 'trees.seed'),
      scale: v.vec2(tr.scale, 'trees.scale'), rings: v.arr(tr.rings, 'trees.rings').map((r, i) => ring(r, `trees.rings[${i}]`)), keepClear: v.arr(tr.keepClear, 'trees.keepClear').map((r, i) => ring(r, `trees.keepClear[${i}]`)),
    },
    takeoff: { seconds: v.num(to.seconds, 'takeoff.seconds', 0.3), fadeFrom: v.num(to.fadeFrom, 'takeoff.fadeFrom', 0, 1), rise: v.num(to.rise, 'takeoff.rise', 0), drift: v.vec3(to.drift, 'takeoff.drift') },
  };
}

export const HOME = parseHome(homeJson);

export interface TreeSpot { model: string; x: number; z: number; rotY: number; scale: number }

/** Where the background trees go: spread along the rings, jittered, none inside a keep-clear ellipse. Deterministic per seed. */
export function treeLayout(t: HomeConfig['trees']): TreeSpot[] {
  const rng = seededRng(t.seed);
  const out: TreeSpot[] = [];
  const inside = (e: { x: number; z: number; rx: number; rz: number }, x: number, z: number) => ((x - e.x) / e.rx) ** 2 + ((z - e.z) / e.rz) ** 2 < 1;
  const total = t.rings.reduce((s, r) => s + r.n, 0) || 1;
  for (const r of t.rings) {
    const n = Math.round((r.n / total) * t.count);
    for (let i = 0; i < n; i++) {
      const x = r.x + (rng() * 2 - 1) * r.rx;
      const z = r.z + (rng() * 2 - 1) * r.rz;
      if (t.keepClear.some((k) => inside(k, x, z))) continue;
      out.push({ model: t.models[Math.floor(rng() * t.models.length)]!, x, z, rotY: rng() * 360, scale: t.scale[0] + rng() * (t.scale[1] - t.scale[0]) });
    }
  }
  return out;
}

/** Camera orbit position for time `t`: a slow sinusoidal orbit + push that loops exactly every `periodSeconds`. */
export function cameraAt(c: HomeConfig['camera'], t: number): { x: number; y: number; z: number } {
  const ph = (t / c.periodSeconds) * Math.PI * 2;
  const ang = ((c.baseAngleDeg + Math.sin(ph) * c.driftDeg) * Math.PI) / 180;
  const r = c.radius - Math.sin(ph) * c.push;
  return { x: c.target[0] + Math.sin(ang) * r, y: c.height + Math.sin(ph) * 0.25, z: c.target[2] + Math.cos(ang) * r };
}
