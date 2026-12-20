/** data/letters.json: the kid's letters. Pure logic: parsing + a seeded pick per house. */
import { V, type Json } from '../data/validate';
import { pickOne, seededRng } from '../core/rng';
import lettersJson from '../data/letters.json';

export interface Letter {
  id: string;
  from: string;
  /** M7: the gift the kid hopes for (a gift id). */
  wants: string;
  text: string;
}

export function parseLetters(raw: Json, file = 'letters.json'): Letter[] {
  const v = new V(file);
  const list = v.arr(v.obj(raw, '$').letters, 'letters').map((r, i): Letter => {
    const o = v.obj(r, `letters[${i}]`);
    return { id: v.str(o.id, `letters[${i}].id`), from: v.str(o.from, `letters[${i}].from`), wants: v.str(o.wants, `letters[${i}].wants`), text: v.str(o.text, `letters[${i}].text`) };
  });
  if (list.length === 0) v.fail('letters', 'needs at least one letter');
  if (new Set(list.map((l) => l.id)).size !== list.length) v.fail('letters', 'duplicate letter id');
  return list;
}

export const LETTERS = parseLetters(lettersJson);

/** The same house always holds the same letter. */
export function pickLetter(seed: string, list: Letter[] = LETTERS): Letter {
  return pickOne(list, seededRng(`${seed}:letter`));
}
