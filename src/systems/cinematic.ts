/**
 * Cinematic timeline for the intro and the ending: a list of beats, each with camera shots, captions and sound cues.
 * Everything here is pure (no THREE, no DOM); the scene (scenes/cinematic/CinematicScene.ts) draws it. Data: data/intro.json, data/ending.json.
 */
import { V, type Json } from '../data/validate';

export type V3 = [number, number, number];
export type EaseName = 'linear' | 'in' | 'out' | 'inOut';
/** What covers the screen at the end of a beat (and uncovers it at the start of the next). */
export type Cover = 'none' | 'black' | 'white';

export interface ShotDef { at: number; from: V3; to: V3; look: V3; lookTo: V3; ease: EaseName; fov: number }
export interface CaptionDef { at: number; until: number; text: string; speaker: string | null; big: boolean }
export interface SfxDef { at: number; id: string }
export interface BeatDef {
  id: string;
  seconds: number;
  /** Empty = the set moves the camera itself. */
  shots: ShotDef[];
  captions: CaptionDef[];
  sfx: SfxDef[];
  cover: Cover;
}

export interface CinematicConfig {
  music: string | null;
  skipLabel: string;
  beats: BeatDef[];
  /** Free numbers the 3D sets read (sizes, timings): tune in the JSON. */
  params: Record<string, number>;
  /** Every on-screen line that is not a caption (ticker, results labels…). */
  text: Record<string, string>;
}

const EASES: readonly EaseName[] = ['linear', 'in', 'out', 'inOut'];

export function ease(name: EaseName, k: number): number {
  const x = Math.min(1, Math.max(0, k));
  switch (name) {
    case 'in': return x * x;
    case 'out': return 1 - (1 - x) * (1 - x);
    case 'inOut': return x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x);
    default: return x;
  }
}

export function parseCinematic(raw: Json, file: string): CinematicConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const beatIds = new Set<string>();
  const beats = v.arr(o.beats, 'beats').map((b, i): BeatDef => {
    const p = `beats[${i}]`;
    const d = v.obj(b, p);
    const id = v.str(d.id, `${p}.id`);
    if (beatIds.has(id)) v.fail(`${p}.id`, `duplicate beat "${id}"`);
    beatIds.add(id);
    const seconds = v.num(d.seconds, `${p}.seconds`, 0.5, 60);
    const shots = (d.shots === undefined ? [] : v.arr(d.shots, `${p}.shots`)).map((s, j): ShotDef => {
      const q = `${p}.shots[${j}]`;
      const sd = v.obj(s, q);
      const e = v.optStr(sd.ease, `${q}.ease`) ?? 'inOut';
      if (!EASES.includes(e as EaseName)) v.fail(`${q}.ease`, `must be one of ${EASES.join(', ')}`);
      const from = v.vec3(sd.from, `${q}.from`), look = v.vec3(sd.look, `${q}.look`);
      return {
        at: v.optNum(sd.at, `${q}.at`, 0, 0, seconds), from, to: sd.to === undefined ? from : v.vec3(sd.to, `${q}.to`),
        look, lookTo: sd.lookTo === undefined ? look : v.vec3(sd.lookTo, `${q}.lookTo`), ease: e as EaseName, fov: v.optNum(sd.fov, `${q}.fov`, 36, 10, 90),
      };
    });
    for (let j = 1; j < shots.length; j++) if (shots[j]!.at <= shots[j - 1]!.at) v.fail(`${p}.shots[${j}].at`, 'shots must be in time order');
    if (shots.length > 0 && shots[0]!.at !== 0) v.fail(`${p}.shots[0].at`, 'the first shot must start at 0');
    const captions = (d.captions === undefined ? [] : v.arr(d.captions, `${p}.captions`)).map((c, j): CaptionDef => {
      const q = `${p}.captions[${j}]`;
      const cd = v.obj(c, q);
      const at = v.num(cd.at, `${q}.at`, 0, seconds);
      return { at, until: v.optNum(cd.until, `${q}.until`, seconds, at, seconds), text: v.str(cd.text, `${q}.text`), speaker: v.optStr(cd.speaker, `${q}.speaker`) ?? null, big: v.optBool(cd.big, `${q}.big`, false) };
    });
    const sfx = (d.sfx === undefined ? [] : v.arr(d.sfx, `${p}.sfx`)).map((s, j): SfxDef => {
      const sd = v.obj(s, `${p}.sfx[${j}]`);
      return { at: v.num(sd.at, `${p}.sfx[${j}].at`, 0, seconds), id: v.str(sd.id, `${p}.sfx[${j}].id`) };
    });
    const cover = v.optStr(d.cover, `${p}.cover`) ?? 'none';
    if (cover !== 'none' && cover !== 'black' && cover !== 'white') v.fail(`${p}.cover`, 'must be none / black / white');
    return { id, seconds, shots, captions, sfx, cover: cover as Cover };
  });
  if (beats.length === 0) v.fail('beats', 'needs at least one beat');
  const params = Object.fromEntries(Object.entries(v.obj(o.params ?? {}, 'params')).map(([k, x]) => [k, v.num(x, `params.${k}`)]));
  const text = Object.fromEntries(Object.entries(v.obj(o.text ?? {}, 'text')).map(([k, x]) => [k, v.str(x, `text.${k}`)]));
  return { music: v.optStr(o.music, 'music') ?? null, skipLabel: v.optStr(o.skipLabel, 'skipLabel') ?? 'Skip', beats, params, text };
}

export interface Pose { pos: V3; look: V3; fov: number }

const lerp3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Camera pose `local` seconds into a beat (null when the beat has no shots). */
export function poseAt(beat: BeatDef, local: number): Pose | null {
  const { shots } = beat;
  if (shots.length === 0) return null;
  let i = shots.length - 1;
  while (i > 0 && shots[i]!.at > local) i--;
  const s = shots[i]!;
  const end = i + 1 < shots.length ? shots[i + 1]!.at : beat.seconds;
  const k = ease(s.ease, end > s.at ? (local - s.at) / (end - s.at) : 1);
  return { pos: lerp3(s.from, s.to, k), look: lerp3(s.look, s.lookTo, k), fov: s.fov };
}

export function captionsAt(beat: BeatDef, local: number): CaptionDef[] {
  return beat.captions.filter((c) => local >= c.at && local < c.until);
}

/** 0..1 amount of the cover colour at this moment (1 = fully covered), `edge` seconds of fade at each beat boundary. */
export function coverAmount(beats: readonly BeatDef[], index: number, local: number, edge: number): { amount: number; colour: Cover } {
  const b = beats[index]!;
  const prev = index > 0 ? beats[index - 1]! : null;
  if (prev && prev.cover !== 'none' && local < edge) return { amount: 1 - local / edge, colour: prev.cover };
  if (b.cover !== 'none' && local > b.seconds - edge) return { amount: (local - (b.seconds - edge)) / edge, colour: b.cover };
  return { amount: 0, colour: 'none' };
}

export interface StepResult {
  /** Beat indexes that began during this step. */
  entered: number[];
  sfx: string[];
  finished: boolean;
}

export class Timeline {
  t = 0;
  private firedSfx = new Set<string>();
  private lastBeat = -1;
  private finishedFlag = false;
  private readonly starts: number[];

  constructor(readonly beats: readonly BeatDef[]) {
    let at = 0;
    this.starts = beats.map((b) => {
      const s = at;
      at += b.seconds;
      return s;
    });
    this.total = at;
  }

  readonly total: number;

  get done(): boolean {
    return this.finishedFlag;
  }

  /** Where we are: beat index, seconds into it, and 0..1 progress through it. */
  at(): { index: number; local: number; k: number } {
    const t = Math.min(this.t, this.total - 1e-6);
    let i = this.beats.length - 1;
    while (i > 0 && this.starts[i]! > t) i--;
    const local = t - this.starts[i]!;
    return { index: i, local, k: local / this.beats[i]!.seconds };
  }

  step(dt: number): StepResult {
    const out: StepResult = { entered: [], sfx: [], finished: false };
    if (this.finishedFlag) return out;
    this.t += dt;
    const { index } = this.at();
    while (this.lastBeat < index) out.entered.push(++this.lastBeat);
    for (let i = 0; i <= index; i++) {
      for (const [j, s] of this.beats[i]!.sfx.entries()) {
        const key = `${i}:${j}`;
        if (!this.firedSfx.has(key) && this.t >= this.starts[i]! + s.at) {
          this.firedSfx.add(key);
          out.sfx.push(s.id);
        }
      }
    }
    if (this.t >= this.total) {
      this.finishedFlag = true;
      out.finished = true;
    }
    return out;
  }

  /** Jump to the end (skip). No sound cues are fired for what was skipped. */
  skipToEnd(): StepResult {
    this.t = this.total;
    this.finishedFlag = true;
    return { entered: [], sfx: [], finished: true };
  }
}
