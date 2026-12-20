import { describe, expect, it } from 'vitest';
import { GIFT_FILE, GIFTS, GiftLedger, giftById, parseGifts, pickerGifts, recordGift, summaryLine } from './gifts';
import { LETTERS, pickLetter } from './letters';
import { EventBus } from '../core/events';

describe('gifts.json', () => {
  it('has the six picker gifts from the brief and a pool bigger than the picker', () => {
    for (const id of ['dinosaur', 'robot_kit', 'bicycle', 'puppy_plush', 'telescope', 'socks']) expect(giftById(id)).toBeTruthy();
    expect(GIFTS.length).toBeGreaterThan(GIFT_FILE.picker.size);
  });

  it('rejects an unknown always-gift', () => {
    expect(() => parseGifts({ ...GIFT_FILE, picker: { size: 6, always: ['nope'] } })).toThrow(/unknown gift/);
  });
});

describe('the gift picker', () => {
  it('always offers the right gift, the sock joke, and size gifts in total, without duplicates', () => {
    for (const l of LETTERS) {
      const g = pickerGifts(l, `r1:${l.id}`);
      expect(g).toHaveLength(GIFT_FILE.picker.size);
      expect(g.some((x) => x.id === l.wants)).toBe(true);
      expect(g.some((x) => x.id === 'socks')).toBe(true);
      expect(new Set(g.map((x) => x.id)).size).toBe(g.length);
    }
  });

  it("is stable for a house, and the right gift isn't always in the same slot", () => {
    const l = pickLetter('r1:h1', 'r1');
    expect(pickerGifts(l, 'r1:h1').map((g) => g.id)).toEqual(pickerGifts(l, 'r1:h1').map((g) => g.id));
    const slots = new Set(Array.from({ length: 30 }, (_, i) => pickerGifts(l, `r1:h${i}`).findIndex((g) => g.id === l.wants)));
    expect(slots.size).toBeGreaterThan(2);
  });
});

describe('recording the gift', () => {
  const arjun = LETTERS.find((l) => l.id === 'boat')!;

  it('the wrong gift is recorded as incorrect with the funny line', () => {
    const r = recordGift('h3', arjun, giftById('socks')!);
    expect(r).toMatchObject({ houseId: 'h3', kid: 'Arjun', wantedId: 'telescope', gotId: 'socks', correct: false });
    expect(r.line).toBe('Arjun wanted a telescope. Arjun got socks.');
  });

  it('the right gift is recorded as correct', () => {
    const r = recordGift('h3', arjun, giftById('telescope')!);
    expect(r.correct).toBe(true);
    expect(r.line).toContain('exactly that');
    expect(summaryLine('Mabel', giftById('dinosaur')!, giftById('kite')!)).toBe('Mabel wanted a dinosaur. Mabel got a kite.');
  });

  it('the ledger keeps one record per house (for the dawn summary)', () => {
    const bus = new EventBus();
    const ledger = new GiftLedger(bus);
    bus.emit('gift:chosen', recordGift('h1', arjun, giftById('socks')!));
    bus.emit('gift:chosen', recordGift('h2', arjun, giftById('telescope')!));
    expect(ledger.correct).toBe(1);
    expect(ledger.wrong).toBe(1);
    bus.emit('gift:chosen', recordGift('h1', arjun, giftById('telescope')!));
    expect(ledger.records).toHaveLength(2);
    expect(ledger.wrong).toBe(0);
    ledger.dispose();
    bus.emit('gift:chosen', recordGift('h9', arjun, giftById('socks')!));
    expect(ledger.records).toHaveLength(2);
  });
});
