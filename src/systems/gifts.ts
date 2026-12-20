/** data/gifts.json: the gift pool, the picker's six, and the ledger of what each kid got (pure). */
import { V, type Json } from '../data/validate';
import { seededRng, shuffled } from '../core/rng';
import type { EventBus } from '../core/events';
import type { Letter } from './letters';
import giftsJson from '../data/gifts.json';

export interface Gift { id: string; name: string; label: string; icon: string }
export interface GiftText {
  title: string; hint: string; letterButton: string; place: string; later: string; selected: string; keysHint: string;
  wrongLine: string; rightLine: string;
}
export interface GiftFile { picker: { size: number; always: string[] }; text: GiftText; gifts: Gift[] }

export function parseGifts(raw: Json, file = 'gifts.json'): GiftFile {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const pk = v.obj(o.picker, 'picker');
  const t = v.obj(o.text, 'text');
  const text = {} as GiftText;
  for (const k of ['title', 'hint', 'letterButton', 'place', 'later', 'selected', 'keysHint', 'wrongLine', 'rightLine'] as const) text[k] = v.str(t[k], `text.${k}`);
  const gifts = v.arr(o.gifts, 'gifts').map((g, i): Gift => {
    const go = v.obj(g, `gifts[${i}]`);
    return { id: v.str(go.id, `gifts[${i}].id`), name: v.str(go.name, `gifts[${i}].name`), label: v.str(go.label, `gifts[${i}].label`), icon: v.str(go.icon, `gifts[${i}].icon`) };
  });
  if (new Set(gifts.map((g) => g.id)).size !== gifts.length) v.fail('gifts', 'duplicate gift id');
  const ids = new Set(gifts.map((g) => g.id));
  const always = v.arr(pk.always, 'picker.always').map((a, i) => v.str(a, `picker.always[${i}]`));
  for (const a of always) if (!ids.has(a)) v.fail('picker.always', `unknown gift "${a}"`);
  const size = v.num(pk.size, 'picker.size', 2, 12);
  if (gifts.length < size) v.fail('gifts', `needs at least picker.size (${size}) gifts`);
  if (always.length >= size) v.fail('picker.always', 'must leave room for the right gift and others');
  return { picker: { size, always }, text, gifts };
}

export const GIFT_FILE = parseGifts(giftsJson);
export const GIFTS = GIFT_FILE.gifts;

export function giftById(id: string, list: Gift[] = GIFTS): Gift | undefined {
  return list.find((g) => g.id === id);
}

/**
 * The gifts shown for a house: the one the kid wants, the `always` ones (the sock joke), then random
 * others up to `size`; shuffled, the same for the same seed.
 */
export function pickerGifts(letter: Letter, seed: string, file: GiftFile = GIFT_FILE): Gift[] {
  const rng = seededRng(`${seed}:gifts`);
  const byId = new Map(file.gifts.map((g) => [g.id, g]));
  const chosen: Gift[] = [];
  const add = (id: string) => {
    const g = byId.get(id);
    if (g && !chosen.includes(g)) chosen.push(g);
  };
  add(letter.wants);
  for (const id of file.picker.always) add(id);
  for (const g of shuffled(file.gifts, rng)) if (chosen.length < file.picker.size) add(g.id);
  return shuffled(chosen, rng);
}

export interface GiftRecord { houseId: string; kid: string; wantedId: string; gotId: string; correct: boolean; line: string }

/** "Arjun wanted a telescope. Arjun got socks." */
export function summaryLine(kid: string, wanted: Gift, got: Gift, file: GiftFile = GIFT_FILE): string {
  const tpl = wanted.id === got.id ? file.text.rightLine : file.text.wrongLine;
  return tpl.replaceAll('{name}', kid).replaceAll('{want}', wanted.label).replaceAll('{got}', got.label);
}

export function recordGift(houseId: string, letter: Letter, got: Gift, file: GiftFile = GIFT_FILE): GiftRecord {
  const wanted = giftById(letter.wants, file.gifts);
  if (!wanted) throw new Error(`letter "${letter.id}" wants unknown gift "${letter.wants}"`);
  return { houseId, kid: letter.name, wantedId: wanted.id, gotId: got.id, correct: wanted.id === got.id, line: summaryLine(letter.name, wanted, got, file) };
}

/** Collects `gift:chosen` for the dawn summary (M8). One entry per house (a re-pick replaces it). */
export class GiftLedger {
  private byHouse = new Map<string, GiftRecord>();
  private off: () => void;

  constructor(bus: EventBus) {
    this.off = bus.on('gift:chosen', (r) => this.byHouse.set(r.houseId, { ...r }));
  }

  get records(): GiftRecord[] {
    return [...this.byHouse.values()];
  }

  get correct(): number {
    return this.records.filter((r) => r.correct).length;
  }

  get wrong(): number {
    return this.records.filter((r) => !r.correct).length;
  }

  dispose(): void {
    this.off();
  }
}
