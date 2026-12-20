import { describe, expect, it } from 'vitest';
import { DIALOGUES, DialogueDeck, DialogueRunner, dialogueById, dialoguesInPool, fillVars, parseDialogues } from './dialogue';
import { kidTalkEffect } from './kidTalk';
import { seededRng } from '../core/rng';
import { GIFT_FILE } from './gifts';
import { LETTERS } from './letters';
import { INTERIOR } from './interiorData';

const RULES = { successWake: 0.4, okayWake: 0.7, failWanted: 2 };

describe('dialogues.json', () => {
  it('has a pool of about 8 kid dialogues with 3 choices: one success, one okay, one fail', () => {
    const kid = dialoguesInPool('kid');
    expect(kid.length).toBeGreaterThanOrEqual(8);
    for (const d of kid) {
      expect(d.choices.map((c) => c.outcome).sort()).toEqual(['fail', 'okay', 'success']);
      expect(d.speaker.portrait).toBe('kid_sleeping');
    }
  });

  it("the good answer isn't always the first option", () => {
    const pos = new Set(dialoguesInPool('kid').map((d) => d.choices.findIndex((c) => c.outcome === 'success')));
    expect(pos.size).toBe(3);
    expect(dialoguesInPool('kid').filter((d) => d.choices[0]!.outcome === 'success').length).toBeLessThan(dialoguesInPool('kid').length / 2);
  });

  it('the interior config points at an existing pool', () => {
    expect(dialoguesInPool(INTERIOR.talk.pool).length).toBeGreaterThan(0);
  });

  it('validates: unknown mood, too many choices, duplicate ids, no lines', () => {
    const base = DIALOGUES[0]!;
    const file = (d: unknown[]) => ({ ui: { charsPerSecond: 50, hintKeys: 'a', hintTouch: 'b', next: 'c' }, dialogues: d });
    expect(() => parseDialogues(file([{ ...base, speaker: { ...base.speaker, mood: 'sulky' } }]))).toThrow(/mood/);
    expect(() => parseDialogues(file([{ ...base, choices: [...base.choices, base.choices[0]] }]))).toThrow(/at most 3/);
    expect(() => parseDialogues(file([base, base]))).toThrow(/duplicate/);
    expect(() => parseDialogues(file([{ ...base, lines: [] }]))).toThrow(/at least one line/);
  });
});

describe('DialogueRunner', () => {
  const d = dialogueById('kid_dreaming')!;

  it('types the line, opens the choices, then the response, then ends with the outcome', () => {
    const r = new DialogueRunner(d, 50, { kid: 'MABEL, 6' });
    expect(r.state).toBe('line');
    r.update(0.1);
    expect(r.visibleText.length).toBe(5);
    expect(r.choose(0)).toBe(false); // not yet
    r.update(10);
    expect(r.state).toBe('choices');
    expect(r.choose(1)).toBe(true);
    expect(r.state).toBe('response');
    expect(r.visibleText).toBe('');
    r.advance(); // skip the typewriter
    expect(r.revealed).toBe(true);
    expect(r.done).toBe(false);
    r.advance();
    expect(r.done).toBe(true);
    expect(r.outcome).toBe('okay');
  });

  it('tap skips the typewriter straight to the choices', () => {
    const r = new DialogueRunner(d, 5);
    r.advance();
    expect(r.state).toBe('choices');
  });

  it('routes every choice to its own outcome', () => {
    for (const dlg of dialoguesInPool('kid')) {
      dlg.choices.forEach((c, i) => {
        const r = new DialogueRunner(dlg, 100);
        r.advance();
        expect(r.choose(i)).toBe(true);
        r.advance();
        r.advance();
        expect(r.outcome).toBe(c.outcome);
        expect(r.picked).toBe(i);
      });
    }
  });

  it('multi-line dialogues without choices end on the last tap', () => {
    const intro = { ...d, lines: ['One.', 'Two.'], choices: [] };
    const r = new DialogueRunner(intro, 1000);
    r.advance();
    expect(r.state).toBe('line');
    r.advance(); // reveal / next
    r.advance();
    r.advance();
    expect(r.done).toBe(true);
    expect(r.outcome).toBe('done');
  });

  it('fills {kid}', () => {
    expect(new DialogueRunner(d, 10, { kid: 'ARJUN, 7' }).speakerName).toBe('ARJUN, 7');
    expect(fillVars('hi {x} {y}', { x: 'A' })).toBe('hi A {y}');
  });
});

describe('DialogueDeck: no repeat in one house', () => {
  it('hands out every dialogue once before any repeats', () => {
    const pool = dialoguesInPool('kid');
    const deck = new DialogueDeck(pool, seededRng('r1:h1:talk'));
    const first = Array.from({ length: pool.length }, () => deck.next().id);
    expect(new Set(first).size).toBe(pool.length);
    const again = deck.next();
    expect(again.id).not.toBe(first[first.length - 1]);
  });

  it('is deterministic per seed', () => {
    const pool = dialoguesInPool('kid');
    const a = new DialogueDeck(pool, seededRng('s')).next().id;
    expect(new DialogueDeck(pool, seededRng('s')).next().id).toBe(a);
  });
});

describe('kid talk outcomes', () => {
  it('success: back to sleep, wake meter reset to 40%', () => {
    expect(kidTalkEffect('success', RULES)).toMatchObject({ asleep: true, wakeReset: 0.4, wanted: 0, parentComes: false });
  });
  it('okay: back to sleep, wake meter reset to only 70%', () => {
    expect(kidTalkEffect('okay', RULES)).toMatchObject({ asleep: true, wakeReset: 0.7, wanted: 0, parentComes: false });
  });
  it('fail (or anything unknown): MOOOM! Wanted +2 and the parent comes', () => {
    for (const o of ['fail', 'done', 'nonsense']) expect(kidTalkEffect(o, RULES)).toMatchObject({ outcome: 'fail', asleep: false, wakeReset: null, wanted: 2, parentComes: true });
  });
  it('the shipped config matches the spec', () => {
    expect(INTERIOR.talk.successWake).toBe(0.4);
    expect(INTERIOR.talk.okayWake).toBe(0.7);
    expect(INTERIOR.kidWoke.wanted).toBe(2);
  });
});

describe('letters ↔ gifts', () => {
  it('every letter wants an existing gift', () => {
    const ids = new Set(GIFT_FILE.gifts.map((g) => g.id));
    for (const l of LETTERS) expect(ids.has(l.wants)).toBe(true);
  });
});
