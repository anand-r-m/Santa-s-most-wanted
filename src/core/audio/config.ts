import { V, type Json } from '../../data/validate';
import { CATEGORIES, type AudioConfig, type BedLayer, type Category, type FilterDef, type Recipe, type RecipeLayer, type SfxDef, type SfxPart, type TrackAssign } from './types';

const pair = (v: V, x: Json, p: string, d: [number, number]): [number, number] => {
  if (x === undefined) return d;
  if (typeof x === 'number') return [x, x];
  const a = v.arr(x, p);
  return [v.num(a[0], `${p}[0]`), v.num(a[1], `${p}[1]`)];
};

function filter(v: V, x: Json, p: string): FilterDef | null {
  if (x === undefined) return null;
  const o = v.obj(x, p);
  return { type: v.str(o.type, `${p}.type`) as BiquadFilterType, f: pair(v, o.f, `${p}.f`, [1000, 1000]), q: v.optNum(o.q, `${p}.q`, 1, 0.01) };
}

function layer(v: V, x: Json, p: string): RecipeLayer {
  const o = v.obj(x, p);
  const k = v.str(o.k, `${p}.k`);
  if (k !== 't' && k !== 'n') v.fail(`${p}.k`, 'must be t or n');
  const notes = o.notes === undefined ? null : v.arr(o.notes, `${p}.notes`).map((n, i) => v.num(n, `${p}.notes[${i}]`, 1));
  return {
    k, w: (v.optStr(o.w, `${p}.w`) ?? 'sine') as OscillatorType, t: v.optNum(o.t, `${p}.t`, 0, 0), d: v.num(o.d, `${p}.d`, 0.005),
    g: v.optNum(o.g, `${p}.g`, 0.3, 0), a: v.optNum(o.a, `${p}.a`, 0.004, 0), f: pair(v, o.f, `${p}.f`, [440, 440]), notes,
    step: v.optNum(o.step, `${p}.step`, 0.1, 0.01), vib: o.vib === undefined ? null : pair(v, o.vib, `${p}.vib`, [0, 0]), fl: filter(v, o.fl, `${p}.fl`),
  };
}

function recipe(v: V, x: Json, p: string): Recipe {
  const layers = v.arr(v.obj(x, p).layers, `${p}.layers`).map((l, i) => layer(v, l, `${p}.layers[${i}]`));
  let duration = 0;
  for (const l of layers) duration = Math.max(duration, l.t + (l.notes ? l.notes.length * l.step - l.step + l.d : l.d));
  return { layers, duration };
}

function part(v: V, x: Json, p: string): SfxPart {
  const o = v.obj(x, p);
  const s = o.sample;
  return {
    sample: s === undefined ? null : Array.isArray(s) ? s.map((i, n) => v.str(i, `${p}.sample[${n}]`)) : [v.str(s, `${p}.sample`)],
    recipe: v.optStr(o.recipe, `${p}.recipe`) ?? null, vol: v.optNum(o.vol, `${p}.vol`, 1, 0, 2), delay: v.optNum(o.delay, `${p}.delay`, 0, 0), rate: pair(v, o.rate, `${p}.rate`, [1, 1]),
  };
}

function bedLayer(v: V, x: Json, p: string): BedLayer {
  const o = v.obj(x, p);
  const k = v.str(o.k, `${p}.k`);
  if (k !== 'bed' && k !== 'hum' && k !== 'event') v.fail(`${p}.k`, 'must be bed/hum/event');
  const lfo = o.lfo === undefined ? null : v.obj(o.lfo, `${p}.lfo`);
  return {
    k, c: (v.optStr(o.c, `${p}.c`) ?? 'brown') as BedLayer['c'], w: (v.optStr(o.w, `${p}.w`) ?? 'sine') as OscillatorType,
    f: o.f === undefined ? [] : v.arr(o.f, `${p}.f`).map((n, i) => v.num(n, `${p}.f[${i}]`, 1)), fl: filter(v, o.fl, `${p}.fl`),
    g: v.optNum(o.g, `${p}.g`, 0.3, 0), lfo: lfo ? { hz: v.num(lfo.hz, `${p}.lfo.hz`, 0), depth: v.num(lfo.depth, `${p}.lfo.depth`, 0, 1) } : null,
    sfx: v.optStr(o.sfx, `${p}.sfx`) ?? null, every: pair(v, o.every, `${p}.every`, [10, 20]),
  };
}

const strMap = (v: V, x: Json, p: string): Record<string, string> =>
  Object.fromEntries(Object.entries(v.obj(x, p)).map(([k, s]) => [k, v.str(s, `${p}.${k}`)]));

/** `audioIds` = every id in assets.json "audio" (music loops + jingles); `spriteIds` = ids packed in sfx/sprite.json. */
export function parseAudio(raw: Json, audioIds: ReadonlySet<string>, spriteIds: ReadonlySet<string>, file = 'audio.json'): AudioConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const vo = v.obj(o.voices, 'voices'), co = v.obj(o.categories, 'categories'), sp = v.obj(o.spatial, 'spatial'), du = v.obj(o.duck, 'duck');
  const fo = v.obj(o.footsteps, 'footsteps'), go = v.obj(fo.gaits, 'footsteps.gaits'), mo = v.obj(o.music, 'music'), to = v.obj(mo.tension, 'music.tension');
  const categories = {} as Record<Category, number>;
  for (const c of CATEGORIES) categories[c] = v.num(co[c], `categories.${c}`, 0, 2);
  const gait = (k: string) => { const g = v.obj(go[k], `footsteps.gaits.${k}`); return { vol: v.num(g.vol, `${k}.vol`, 0, 2), stride: v.num(g.stride, `${k}.stride`, 0.1), rate: v.num(g.rate, `${k}.rate`, 0.1) }; };
  const track = (id: string, p: string) => { if (!audioIds.has(id)) v.fail(p, `unknown audio id "${id}" (not in assets.json audio)`); return id; };

  const tracks: Record<string, TrackAssign> = {};
  for (const [k, t] of Object.entries(v.obj(mo.tracks, 'music.tracks'))) {
    const to2 = v.obj(t, `music.tracks.${k}`);
    const id = to2.track === null ? null : track(v.str(to2.track, `music.tracks.${k}.track`), `music.tracks.${k}.track`);
    tracks[k] = { track: id, gain: v.optNum(to2.gain, `${k}.gain`, 1, 0, 1.5), rate: v.optNum(to2.rate, `${k}.rate`, 1, 0.5, 2), comment: v.optStr(to2.comment, `${k}.comment`) ?? '' };
  }
  const stingers: AudioConfig['music']['stingers'] = {};
  for (const [k, t] of Object.entries(v.obj(mo.stingers, 'music.stingers'))) {
    const s = v.obj(t, `music.stingers.${k}`);
    stingers[k] = { track: track(v.str(s.track, `stingers.${k}.track`), `stingers.${k}.track`), comment: v.optStr(s.comment, `${k}.comment`) ?? '' };
  }

  const recipes: Record<string, Recipe> = {};
  for (const [k, r] of Object.entries(v.obj(o.recipes, 'recipes'))) recipes[k] = recipe(v, r, `recipes.${k}`);

  const sfx: Record<string, SfxDef> = {};
  for (const [k, s] of Object.entries(v.obj(o.sfx, 'sfx'))) {
    const so = v.obj(s, `sfx.${k}`);
    const cat = v.str(so.cat, `sfx.${k}.cat`) as Category;
    if (!CATEGORIES.includes(cat)) v.fail(`sfx.${k}.cat`, `must be ${CATEGORIES.join('/')}`);
    const parts = v.arr(so.parts, `sfx.${k}.parts`).map((x, i) => part(v, x, `sfx.${k}.parts[${i}]`));
    let duration = 0;
    parts.forEach((pt, i) => {
      if (pt.recipe && !recipes[pt.recipe]) v.fail(`sfx.${k}.parts[${i}].recipe`, `unknown recipe "${pt.recipe}"`);
      for (const sid of pt.sample ?? []) if (!spriteIds.has(sid) && !audioIds.has(sid)) v.fail(`sfx.${k}.parts[${i}].sample`, `unknown sample "${sid}"`);
      const len = pt.recipe ? recipes[pt.recipe]!.duration : 1.6;
      duration = Math.max(duration, pt.delay + len / Math.min(pt.rate[0], pt.rate[1]));
    });
    sfx[k] = { cat, vol: v.optNum(so.vol, `sfx.${k}.vol`, 1, 0, 2), pri: v.optNum(so.pri, `sfx.${k}.pri`, 1, 0, 3), spatial: v.optBool(so.spatial, `sfx.${k}.spatial`, false), parts, duration };
  }
  const needSfx = (id: string, p: string) => { if (!sfx[id]) v.fail(p, `unknown sfx "${id}"`); return id; };

  const ao = v.obj(o.ambience, 'ambience');
  const beds: Record<string, BedLayer[]> = {};
  for (const [k, b] of Object.entries(v.obj(ao.beds, 'ambience.beds'))) {
    beds[k] = v.arr(v.obj(b, `beds.${k}`).layers, `beds.${k}.layers`).map((l, i) => bedLayer(v, l, `beds.${k}.layers[${i}]`));
    for (const l of beds[k]!) if (l.sfx) needSfx(l.sfx, `beds.${k}.sfx`);
  }
  const ambScenes = strMap(v, ao.scenes, 'ambience.scenes'), ambRegions = strMap(v, ao.regions, 'ambience.regions');
  for (const id of [...Object.values(ambScenes), ...Object.values(ambRegions)]) if (!beds[id]) v.fail('ambience', `unknown bed "${id}"`);

  const events = strMap(v, o.events, 'events');
  for (const [k, id] of Object.entries(events)) needSfx(id, `events.${k}`);
  const co2 = v.obj(o.combat, 'combat');
  const combat = {
    comboPitch: v.arr(co2.comboPitch, 'combat.comboPitch').map((n, i) => v.num(n, `combat.comboPitch[${i}]`, 0.2, 4)),
    hitKinds: strMap(v, co2.hitKinds, 'combat.hitKinds'), abilities: strMap(v, co2.abilities, 'combat.abilities'),
    telegraphKinds: strMap(v, co2.telegraphKinds, 'combat.telegraphKinds'), bossTelegraphs: strMap(v, co2.bossTelegraphs, 'combat.bossTelegraphs'),
  };
  for (const m of [combat.hitKinds, combat.abilities, combat.telegraphKinds, combat.bossTelegraphs]) for (const id of Object.values(m)) needSfx(id, 'combat');
  for (const k of ['explore.r1_village', 'title', 'chase', 'duel', 'boss.1', 'boss.2', 'boss.3', 'interior']) if (!tracks[k]) v.fail('music.tracks', `missing "${k}"`);
  if (!audioIds.has(v.str(to.track, 'music.tension.track'))) v.fail('music.tension.track', 'unknown audio id');
  const ho = v.obj(o.heartbeat, 'heartbeat');
  return {
    voices: { max: v.num(vo.max, 'voices.max', 4), perIdMax: v.num(vo.perIdMax, 'voices.perIdMax', 1), minGapMs: v.num(vo.minGapMs, 'voices.minGapMs', 0) },
    categories,
    spatial: { refDist: v.num(sp.refDist, 'spatial.refDist', 0.1), maxDist: v.num(sp.maxDist, 'spatial.maxDist', 1), rolloff: v.num(sp.rolloff, 'spatial.rolloff', 0.1), panRange: v.num(sp.panRange, 'spatial.panRange', 0.1) },
    duck: { gain: v.num(du.gain, 'duck.gain', 0, 1), attackSec: v.num(du.attackSec, 'duck.attackSec', 0.01), releaseSec: v.num(du.releaseSec, 'duck.releaseSec', 0.01) },
    footsteps: {
      tiptoeBelow: v.num(fo.tiptoeBelow, 'footsteps.tiptoeBelow', 0), runAbove: v.num(fo.runAbove, 'footsteps.runAbove', 0),
      gaits: { tiptoe: gait('tiptoe'), walk: gait('walk'), run: gait('run') },
      exterior: strMap(v, fo.exterior, 'footsteps.exterior'), interior: strMap(v, fo.interior, 'footsteps.interior'),
    },
    music: {
      fadeSec: v.num(mo.fadeSec, 'music.fadeSec', 0.05), chaseFadeSec: v.num(mo.chaseFadeSec, 'music.chaseFadeSec', 0.05),
      tensionFadeSec: v.num(mo.tensionFadeSec, 'music.tensionFadeSec', 0.05), silenceFadeSec: v.num(mo.silenceFadeSec, 'music.silenceFadeSec', 0.05),
      tension: { track: v.str(to.track, 'tension.track'), gain: v.num(to.gain, 'tension.gain', 0, 1.5), from: v.num(to.from, 'tension.from', 0, 1), full: v.num(to.full, 'tension.full', 0, 1), baseDuck: v.num(to.baseDuck, 'tension.baseDuck', 0, 1), comment: v.optStr(to.comment, 'tension.comment') ?? '' },
      tracks, stingers,
    },
    ambience: { fadeSec: v.num(ao.fadeSec, 'ambience.fadeSec', 0.05), scenes: ambScenes, regions: ambRegions, beds },
    sfx, events, combat,
    emitters: Object.fromEntries(Object.entries(v.obj(o.emitters, 'emitters')).map(([k, e]) => [k, v.obj(e, `emitters.${k}`)])),
    heartbeat: { from: v.num(ho.from, 'heartbeat.from', 0, 1), slowSec: v.num(ho.slowSec, 'heartbeat.slowSec', 0.1), fastSec: v.num(ho.fastSec, 'heartbeat.fastSec', 0.1) },
    recipes,
  };
}
