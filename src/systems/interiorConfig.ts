/** data/interior.json: parsing + types. */
import { V, type Json } from '../data/validate';
import type { Inset } from './deliveryConfig';
import type { GaitSpeeds } from '../entities/gait';

export interface PromptText { label: string; key: string }

export interface PointLightDef { color: string; intensity: number; distance: number; decay: number; height: number; flicker: number }

export interface NoiseConfig {
  /** Below this speed Santa makes no footstep noise. */
  silentBelow: number;
  /** Above this speed footsteps count as running. */
  runAbove: number;
  walk: { radius: number; interval: number };
  run: { radius: number; interval: number };
  dashRadius: number;
  toy: { radius: number; stepRadius: number; cooldown: number; approachRadius: number };
}

export interface WakeConfig {
  hearing: number;
  amounts: Record<string, number>;
  farFactor: number;
  decayPerSecond: number;
  decayDelaySeconds: number;
  stirringAt: number;
  markHeight: number;
}

export interface EasyConfig { wakeMul: number; toys: number; patrolPoints: number }

export interface TripTiming { hopSeconds: number; sinkSeconds: number; fadeSeconds: number; riseSeconds: number; hopHeight: number; sootCount: number; sootColor: string }
export interface FlowTiming { dropSeconds: number; dropHeight: number; fadeSeconds: number; placeSeconds: number; climbSeconds: number }

export interface InteriorConfig {
  defaultRoom: string;
  /** `zoom` = the follow zoom (same scale as the exterior's). The whole-house view (intro, peek) zooms out as far as needed (`fitMargin` = extra border, 1 = none). */
  camera: { zoom: number; boundsMargin: number; fitMargin: number; introSeconds: number; zoomRate: number; lookAhead: number; lookAheadRate: number };
  arrows: { size: number; unit: string; insetDesktop: Inset; insetTouch: Inset };
  /** Bloom is turned down indoors so the fire and lamps don't glare. */
  render: { bloomStrength: number };
  /** Indoor gaits: see entities/gait. */
  player: GaitSpeeds;
  walls: { fade: { alpha: number; rate: number; pad: number; targetHeight: number }; backHeight: number; frontHeight: number; innerHeight: number; color: string; capColor: string; skirtColor: string };
  lights: { fire: PointLightDef; lamp: PointLightDef; santa: PointLightDef };
  /** Window panes + the pale floor patches the moon throws through them. */
  moonlight: { paneColor: string; paneGlow: number; patchColor: string; patchOpacity: number; paneBottom: number; paneTop: number; paneWidth: number };
  hide: { range: number; ringColor: string; ringOpacity: number };
  letter: { showSeconds: number; ringColor: string };
  trip: TripTiming;
  flow: FlowTiming;
  interact: { range: number };
  noise: NoiseConfig;
  wake: WakeConfig;
  kidWoke: { wanted: number };
  /** Tutorial-easy houses (see interior.json). */
  easy: EasyConfig;
  /** Talk your way out: the wake meter is reset to `successWake` / `okayWake`; `delaySeconds` = the beat between the kid sitting up and the dialogue; `pool` = the dialogues.json pool. */
  talk: { successWake: number; okayWake: number; delaySeconds: number; pool: string };
  cookies: { heal: number };
  gift: { model: string; scale: number };
  text: {
    prompts: { gift: PromptText; cookies: PromptText; exit: PromptText; letter: PromptText };
    wake: { zzz: string; asleep: string; stirring: string; awake: string; woke: string };
    gait: { tiptoe: string; walk: string; silent: string; loud: string };
    card: { title: string; keys: string; touch: string; button: string };
    peek: string; hintKeys: string; hintTouch: string; exitReady: string; letterFirst: string; hidden: string;
    objectives: { read: string; place: string; escape: string };
    cookiePops: string[]; cookieHeal: string; cookieFull: string;
    kidTalk: { wake: string; scream: string; success: string; okay: string };
  };
}

export function parseInterior(raw: Json, file = 'interior.json'): InteriorConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const nums = <K extends string>(x: Json, p: string, keys: readonly K[], min = 0): Record<K, number> => {
    const so = v.obj(x, p);
    const out = {} as Record<K, number>;
    for (const k of keys) out[k] = v.num(so[k], `${p}.${k}`, min);
    return out;
  };
  const strs = <K extends string>(x: Json, p: string, keys: readonly K[]): Record<K, string> => {
    const so = v.obj(x, p);
    const out = {} as Record<K, string>;
    for (const k of keys) out[k] = v.str(so[k], `${p}.${k}`);
    return out;
  };
  const light = (x: Json, p: string): PointLightDef => ({
    ...nums(x, p, ['intensity', 'distance', 'decay', 'height', 'flicker'] as const),
    color: v.color(v.obj(x, p).color, `${p}.color`),
  });
  const w = v.obj(o.walls, 'walls');
  const l = v.obj(o.lights, 'lights');
  const tr = v.obj(o.trip, 'trip');
  const n = v.obj(o.noise, 'noise');
  const wk = v.obj(o.wake, 'wake');
  const amounts: Record<string, number> = {};
  for (const [k, a] of Object.entries(v.obj(wk.amounts, 'wake.amounts'))) amounts[k] = v.num(a, `wake.amounts.${k}`, 0, 1);
  const g = v.obj(o.gift, 'gift');
  const t = v.obj(o.text, 'text');
  const pr = v.obj(t.prompts, 'text.prompts');
  const prompt = (k: string) => strs(pr[k], `text.prompts.${k}`, ['label', 'key'] as const);
  const mo = v.obj(o.moonlight, 'moonlight');
  const ar = v.obj(o.arrows, 'arrows');
  const inset = (x: Json, p: string): Inset => nums(x, p, ['top', 'right', 'bottom', 'left'] as const);
  const hd = v.obj(o.hide, 'hide');
  const lt = v.obj(o.letter, 'letter');
  const cfg: InteriorConfig = {
    defaultRoom: v.str(o.defaultRoom, 'defaultRoom'),
    camera: { ...nums(o.camera, 'camera', ['zoom', 'boundsMargin', 'introSeconds', 'zoomRate', 'lookAhead', 'lookAheadRate'] as const, 0), fitMargin: v.num(v.obj(o.camera, 'camera').fitMargin, 'camera.fitMargin', 1) },
    arrows: { size: v.num(ar.size, 'arrows.size', 8), unit: v.str(ar.unit, 'arrows.unit'), insetDesktop: inset(ar.insetDesktop, 'arrows.insetDesktop'), insetTouch: inset(ar.insetTouch, 'arrows.insetTouch') },
    render: { bloomStrength: v.num(v.obj(o.render, 'render').bloomStrength, 'render.bloomStrength', 0) },
    player: nums(o.player, 'player', ['tiptoeFraction', 'walkFraction', 'walkPush', 'walkPushHysteresis'] as const),
    walls: {
      fade: nums(w.fade, 'walls.fade', ['alpha', 'rate', 'pad', 'targetHeight'] as const),
      ...nums(w, 'walls', ['backHeight', 'frontHeight', 'innerHeight'] as const, 0.05),
      color: v.color(w.color, 'walls.color'), capColor: v.color(w.capColor, 'walls.capColor'), skirtColor: v.color(w.skirtColor, 'walls.skirtColor'),
    },
    lights: { fire: light(l.fire, 'lights.fire'), lamp: light(l.lamp, 'lights.lamp'), santa: light(l.santa, 'lights.santa') },
    moonlight: {
      ...nums(mo, 'moonlight', ['paneGlow', 'patchOpacity', 'paneBottom', 'paneTop', 'paneWidth'] as const),
      paneColor: v.color(mo.paneColor, 'moonlight.paneColor'), patchColor: v.color(mo.patchColor, 'moonlight.patchColor'),
    },
    hide: { range: v.num(hd.range, 'hide.range', 0), ringColor: v.color(hd.ringColor, 'hide.ringColor'), ringOpacity: v.num(hd.ringOpacity, 'hide.ringOpacity', 0, 1) },
    letter: { showSeconds: v.num(lt.showSeconds, 'letter.showSeconds', 0.5), ringColor: v.color(lt.ringColor, 'letter.ringColor') },
    trip: {
      ...nums(tr, 'trip', ['hopSeconds', 'sinkSeconds', 'fadeSeconds', 'riseSeconds', 'hopHeight', 'sootCount'] as const),
      sootColor: v.color(tr.sootColor, 'trip.sootColor'),
    },
    flow: nums(o.flow, 'flow', ['dropSeconds', 'dropHeight', 'fadeSeconds', 'placeSeconds', 'climbSeconds'] as const),
    interact: nums(o.interact, 'interact', ['range'] as const),
    noise: {
      ...nums(n, 'noise', ['silentBelow', 'runAbove', 'dashRadius'] as const),
      walk: nums(n.walk, 'noise.walk', ['radius', 'interval'] as const),
      run: nums(n.run, 'noise.run', ['radius', 'interval'] as const),
      toy: nums(n.toy, 'noise.toy', ['radius', 'stepRadius', 'cooldown', 'approachRadius'] as const),
    },
    wake: { ...nums(wk, 'wake', ['hearing', 'farFactor', 'decayPerSecond', 'decayDelaySeconds', 'stirringAt', 'markHeight'] as const), amounts },
    kidWoke: nums(o.kidWoke, 'kidWoke', ['wanted'] as const),
    easy: nums(o.easy, 'easy', ['wakeMul', 'toys', 'patrolPoints'] as const),
    talk: { ...nums(o.talk, 'talk', ['successWake', 'okayWake', 'delaySeconds'] as const), pool: v.str(v.obj(o.talk, 'talk').pool, 'talk.pool') },
    cookies: nums(o.cookies, 'cookies', ['heal'] as const),
    gift: { model: v.str(g.model, 'gift.model'), scale: v.num(g.scale, 'gift.scale', 0.01) },
    text: {
      prompts: { gift: prompt('gift'), cookies: prompt('cookies'), exit: prompt('exit'), letter: prompt('letter') },
      wake: strs(t.wake, 'text.wake', ['zzz', 'asleep', 'stirring', 'awake', 'woke'] as const),
      ...strs(t, 'text', ['peek', 'hintKeys', 'hintTouch', 'exitReady', 'letterFirst', 'hidden', 'cookieHeal', 'cookieFull'] as const),
      cookiePops: v.arr(t.cookiePops, 'text.cookiePops').map((x, i) => v.str(x, `text.cookiePops[${i}]`)),
      gait: strs(t.gait, 'text.gait', ['tiptoe', 'walk', 'silent', 'loud'] as const),
      card: strs(t.card, 'text.card', ['title', 'keys', 'touch', 'button'] as const),
      kidTalk: strs(t.kidTalk, 'text.kidTalk', ['wake', 'scream', 'success', 'okay'] as const),
      objectives: strs(t.objectives, 'text.objectives', ['read', 'place', 'escape'] as const),
    },
  };
  const pl = cfg.player;
  if (pl.tiptoeFraction <= 0 || pl.walkFraction <= pl.tiptoeFraction || pl.walkFraction > 1) v.fail('player', 'needs 0 < tiptoeFraction < walkFraction <= 1');
  if (pl.walkPush > 1 || pl.walkPushHysteresis >= pl.walkPush) v.fail('player.walkPush', 'needs hysteresis < walkPush <= 1');
  if (cfg.noise.walk.interval <= 0 || cfg.noise.run.interval <= 0) v.fail('noise', 'step intervals must be > 0');
  if (cfg.noise.runAbove <= cfg.noise.silentBelow) v.fail('noise.runAbove', 'must be > silentBelow');
  if (cfg.text.cookiePops.length === 0) v.fail('text.cookiePops', 'needs at least one line');
  if (cfg.talk.successWake >= cfg.talk.okayWake || cfg.talk.okayWake >= 1) v.fail('talk', 'needs successWake < okayWake < 1');
  if (cfg.wake.stirringAt >= 1) v.fail('wake.stirringAt', 'must be < 1');
  return cfg;
}
