/** data/riddles.json: chimney riddle locks. Parsing + a no-repeat deck (pure). */
import { V, type Json } from '../data/validate';
import { shuffled } from '../core/rng';
import riddlesJson from '../data/riddles.json';

export interface RiddleAnswer { text: string; correct: boolean; absurd: boolean }
export interface Riddle { id: string; q: string; answers: RiddleAnswer[] }
export interface RiddleConfig {
  /** Answer timer per riddle. */
  seconds: number;
  /** Naughty meter points for a wrong answer / timeout. */
  wanted: number;
  clang: { radius: number; source: string };
  closeup: { zoom: number; seconds: number; lift: number };
  wrongFlashSeconds: number;
}
export interface RiddleText { header: string; back: string; footer: string; wrong: string; timeout: string; right: string }
export interface RiddleFile { config: RiddleConfig; text: RiddleText; riddles: Riddle[] }

export const ANSWERS_PER_RIDDLE = 4;

export function parseRiddles(raw: Json, file = 'riddles.json'): RiddleFile {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const c = v.obj(o.config, 'config');
  const cl = v.obj(c.clang, 'config.clang');
  const cu = v.obj(c.closeup, 'config.closeup');
  const config: RiddleConfig = {
    seconds: v.num(c.seconds, 'config.seconds', 1),
    wanted: v.num(c.wanted, 'config.wanted', 0),
    clang: { radius: v.num(cl.radius, 'config.clang.radius', 0), source: v.str(cl.source, 'config.clang.source') },
    closeup: { zoom: v.num(cu.zoom, 'config.closeup.zoom', 1), seconds: v.num(cu.seconds, 'config.closeup.seconds', 0.01), lift: v.num(cu.lift, 'config.closeup.lift') },
    wrongFlashSeconds: v.num(c.wrongFlashSeconds, 'config.wrongFlashSeconds', 0),
  };
  const t = v.obj(o.text, 'text');
  const text = {} as RiddleText;
  for (const k of ['header', 'back', 'footer', 'wrong', 'timeout', 'right'] as const) text[k] = v.str(t[k], `text.${k}`);
  const riddles = v.arr(o.riddles, 'riddles').map((r, i): Riddle => {
    const p = `riddles[${i}]`;
    const ro = v.obj(r, p);
    const answers = v.arr(ro.answers, `${p}.answers`).map((a, j): RiddleAnswer => {
      const ao = v.obj(a, `${p}.answers[${j}]`);
      return { text: v.str(ao.text, `${p}.answers[${j}].text`), correct: v.optBool(ao.correct, `${p}.answers[${j}].correct`, false), absurd: v.optBool(ao.absurd, `${p}.answers[${j}].absurd`, false) };
    });
    if (answers.length !== ANSWERS_PER_RIDDLE) v.fail(`${p}.answers`, `needs exactly ${ANSWERS_PER_RIDDLE} answers`);
    if (answers.filter((a) => a.correct).length !== 1) v.fail(`${p}.answers`, 'needs exactly one correct answer');
    if (answers.filter((a) => a.absurd).length !== 1) v.fail(`${p}.answers`, 'needs exactly one absurd answer');
    if (answers.some((a) => a.correct && a.absurd)) v.fail(`${p}.answers`, 'the correct answer cannot be the absurd one');
    return { id: v.str(ro.id, `${p}.id`), q: v.str(ro.q, `${p}.q`), answers };
  });
  if (riddles.length === 0) v.fail('riddles', 'needs at least one riddle');
  if (new Set(riddles.map((r) => r.id)).size !== riddles.length) v.fail('riddles', 'duplicate riddle id');
  return { config, text, riddles };
}

export const RIDDLE_FILE = parseRiddles(riddlesJson);
export const RIDDLES = RIDDLE_FILE.riddles;

/** Riddles in a shuffled order, none twice until the deck runs out (then reshuffles). */
export class RiddleDeck {
  private left: Riddle[] = [];
  private last: string | null = null;

  constructor(private riddles: Riddle[], private rng: () => number) {}

  next(): Riddle {
    if (this.left.length === 0) {
      this.left = shuffled(this.riddles, this.rng);
      if (this.left.length > 1 && this.left[this.left.length - 1]!.id === this.last) this.left.unshift(this.left.pop()!);
    }
    const r = this.left.pop()!;
    this.last = r.id;
    return r;
  }

  byId(id: string): Riddle | undefined {
    return this.riddles.find((r) => r.id === id);
  }
}

/** The answers in a fresh random order (the right one isn't always first). */
export function shuffleAnswers(r: Riddle, rng: () => number): RiddleAnswer[] {
  return shuffled(r.answers, rng);
}
