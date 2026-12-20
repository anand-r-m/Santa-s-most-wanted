/** data/letters.json: the kid's letters. Pure logic: parsing + a seeded pick per house (and region). */
import { V, type Json } from '../data/validate';
import { pickOne, seededRng } from '../core/rng';
import lettersJson from '../data/letters.json';

export type LetterRegion = 'any' | 'r1' | 'r2' | 'r3' | 'r4';
const REGIONS: readonly string[] = ['any', 'r1', 'r2', 'r3', 'r4'];

export interface Letter {
  id: string;
  /** First name (the summary line: "Arjun wanted a telescope."). */
  name: string;
  age: number;
  /** Signature, "Arjun, age 7". */
  from: string;
  region: LetterRegion;
  /** The gift id the kid really wants (gifts.json). */
  wants: string;
  /** Greeting-less body with the main wish in CAPS. */
  text: string;
  /** The joke wishes (the P.S. list). */
  list: string[];
}

export interface LetterText { dear: string; listTitle: string; close: string; signature: string }
export interface LetterFile { text: LetterText; letters: Letter[] }

export function parseLetters(raw: Json, file = 'letters.json'): LetterFile {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const t = v.obj(o.text, 'text');
  const text: LetterText = { dear: v.str(t.dear, 'text.dear'), listTitle: v.str(t.listTitle, 'text.listTitle'), close: v.str(t.close, 'text.close'), signature: v.str(t.signature, 'text.signature') };
  const letters = v.arr(o.letters, 'letters').map((r, i): Letter => {
    const p = `letters[${i}]`;
    const lo = v.obj(r, p);
    const region = v.str(lo.region, `${p}.region`);
    if (!REGIONS.includes(region)) v.fail(`${p}.region`, `must be one of ${REGIONS.join(', ')}`);
    const name = v.str(lo.name, `${p}.name`);
    const age = v.num(lo.age, `${p}.age`, 1, 17);
    return {
      id: v.str(lo.id, `${p}.id`), name, age, from: `${name}, age ${age}`, region: region as LetterRegion, wants: v.str(lo.wants, `${p}.wants`),
      text: v.str(lo.text, `${p}.text`), list: v.arr(lo.list ?? [], `${p}.list`).map((x, j) => v.str(x, `${p}.list[${j}]`)),
    };
  });
  if (letters.length === 0) v.fail('letters', 'needs at least one letter');
  if (new Set(letters.map((l) => l.id)).size !== letters.length) v.fail('letters', 'duplicate letter id');
  return { text, letters };
}

export const LETTER_FILE = parseLetters(lettersJson);
export const LETTERS = LETTER_FILE.letters;

/** Region tag from a level id ("r3_backwaters" → "r3"). */
export function regionOfLevel(levelId: string): string {
  return /^r\d/.exec(levelId)?.[0] ?? 'any';
}

/** The same house always holds the same letter. Only letters tagged for the region (or `any`) are used. */
export function pickLetter(seed: string, region = 'any', list: Letter[] = LETTERS): Letter {
  const fit = list.filter((l) => l.region === 'any' || l.region === region);
  return pickOne(fit.length > 0 ? fit : list, seededRng(`${seed}:letter`));
}
