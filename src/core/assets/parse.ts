import { V, type Json } from '../../data/validate';
import { ANIM_NAMES, type AnimName, type AssetsData, type AttachDef, type FallbackDef, type ModelDef } from './types';

const SHAPES = ['box', 'capsule', 'cone', 'sphere', 'cylinder'] as const;

function parseModel(v: V, id: string, raw: Json): ModelDef {
  const p = `models.${id}`;
  const o = v.obj(raw, p);
  const src = v.optStr(o.src, `${p}.src`);
  const factory = v.optStr(o.factory, `${p}.factory`);
  const tints: Record<string, string> = {};
  for (const [k, c] of Object.entries(v.obj(o.tints ?? {}, `${p}.tints`))) tints[k] = v.color(c, `${p}.tints.${k}`);
  const emissive: ModelDef['emissive'] = {};
  for (const [k, e] of Object.entries(v.obj(o.emissive ?? {}, `${p}.emissive`))) {
    const eo = v.obj(e, `${p}.emissive.${k}`);
    emissive[k] = { color: v.color(eo.color, `${p}.emissive.${k}.color`), intensity: v.num(eo.intensity, `${p}.emissive.${k}.intensity`, 0) };
  }
  const anims: Partial<Record<AnimName, string>> = {};
  for (const [k, clip] of Object.entries(v.obj(o.anims ?? {}, `${p}.anims`))) {
    if (!(ANIM_NAMES as readonly string[]).includes(k)) v.fail(`${p}.anims.${k}`, `unknown anim name (use ${ANIM_NAMES.join('/')})`);
    anims[k as AnimName] = v.str(clip, `${p}.anims.${k}`);
  }
  const attach: AttachDef[] = v.arr(o.attach ?? [], `${p}.attach`).map((a, i) => {
    const ap = `${p}.attach[${i}]`;
    const ao = v.obj(a, ap);
    return {
      factory: v.str(ao.factory, `${ap}.factory`),
      bone: v.optStr(ao.bone, `${ap}.bone`),
      pos: ao.pos === undefined ? undefined : v.vec3(ao.pos, `${ap}.pos`),
      rot: ao.rot === undefined ? undefined : v.vec3(ao.rot, `${ap}.rot`),
      scale: ao.scale === undefined ? undefined : v.num(ao.scale, `${ap}.scale`, 0),
      params: ao.params === undefined ? undefined : v.obj(ao.params, `${ap}.params`),
    };
  });
  let fallback: FallbackDef | undefined;
  if (o.fallback !== undefined) {
    const f = v.obj(o.fallback, `${p}.fallback`);
    const shape = v.str(f.shape, `${p}.fallback.shape`);
    if (!(SHAPES as readonly string[]).includes(shape)) v.fail(`${p}.fallback.shape`, `must be one of ${SHAPES.join('/')}`);
    fallback = { shape: shape as FallbackDef['shape'], color: v.color(f.color, `${p}.fallback.color`), size: v.vec3(f.size, `${p}.fallback.size`) };
  }
  const tags = v.arr(o.tags ?? [], `${p}.tags`).map((t, i) => v.str(t, `${p}.tags[${i}]`));
  return {
    src,
    factory,
    params: v.obj(o.params ?? {}, `${p}.params`),
    scale: v.optNum(o.scale, `${p}.scale`, 1, 0),
    girth: v.optNum(o.girth, `${p}.girth`, 1, 0.1),
    rotY: v.optNum(o.rotY, `${p}.rotY`, 0),
    yOffset: v.optNum(o.yOffset, `${p}.yOffset`, 0),
    tints,
    emissive,
    anims,
    attach,
    hide: v.arr(o.hide ?? [], `${p}.hide`).map((h, i) => v.str(h, `${p}.hide[${i}]`)),
    fallback,
    tags,
    center: v.optBool(o.center, `${p}.center`, !tags.includes('character')),
    label: v.optStr(o.label, `${p}.label`),
  };
}

export function parseAssets(raw: Json, file = 'assets.json'): AssetsData {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const models: AssetsData['models'] = {};
  for (const [id, m] of Object.entries(v.obj(o.models ?? {}, 'models'))) {
    if (id.startsWith('_')) continue; // comments
    models[id] = parseModel(v, id, m);
  }
  const audio: AssetsData['audio'] = {};
  for (const [id, a] of Object.entries(v.obj(o.audio ?? {}, 'audio'))) {
    if (id.startsWith('_')) continue;
    const ao = v.obj(a, `audio.${id}`);
    audio[id] = {
      src: v.str(ao.src, `audio.${id}.src`),
      volume: v.optNum(ao.volume, `audio.${id}.volume`, 1, 0, 1),
      loop: v.optBool(ao.loop, `audio.${id}.loop`, false),
    };
  }
  const vfx: AssetsData['vfx'] = {};
  for (const [id, a] of Object.entries(v.obj(o.vfx ?? {}, 'vfx'))) {
    if (id.startsWith('_')) continue;
    vfx[id] = { src: v.str(v.obj(a, `vfx.${id}`).src, `vfx.${id}.src`) };
  }
  return { models, audio, vfx };
}
