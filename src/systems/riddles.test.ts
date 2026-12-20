import { describe, expect, it } from 'vitest';
import { ANSWERS_PER_RIDDLE, RIDDLE_FILE, RIDDLES, RiddleDeck, parseRiddles, shuffleAnswers } from './riddles';
import { RiddleLock } from './riddleLock';
import { DeliverySystem } from './deliverySystem';
import { EventBus } from '../core/events';
import { seededRng } from '../core/rng';

const CFG = { ...RIDDLE_FILE.config, wrongFlashSeconds: 0.4 };

function setup(total = 3) {
  const bus = new EventBus();
  const log: string[] = [];
  const noises: { x: number; z: number; radius: number; source: string }[] = [];
  const wanted: number[] = [];
  bus.on('noise:emitted', (n) => noises.push(n));
  bus.on('wanted:add', (w) => wanted.push(w.amount));
  for (const k of ['lock:riddle', 'lock:wrong', 'lock:solved', 'lock:cancel'] as const) bus.on(k, () => log.push(k));
  const lock = new RiddleLock(bus, CFG, new RiddleDeck(RIDDLES, seededRng('t')), seededRng('t2'), total, () => ({ x: 7, z: 9 }));
  return { bus, lock, log, noises, wanted };
}
const wrongIndex = (l: RiddleLock) => l.view!.answers.findIndex((a) => !a.correct);
const rightIndex = (l: RiddleLock) => l.view!.answers.findIndex((a) => a.correct);

describe('riddles.json', () => {
  it('has about 30 riddles, each with exactly 4 answers: one correct, one absurd', () => {
    expect(RIDDLES.length).toBeGreaterThanOrEqual(30);
    for (const r of RIDDLES) {
      expect(r.answers).toHaveLength(ANSWERS_PER_RIDDLE);
      expect(r.answers.filter((a) => a.correct)).toHaveLength(1);
      expect(r.answers.filter((a) => a.absurd)).toHaveLength(1);
      expect(r.answers.some((a) => a.correct && a.absurd)).toBe(false);
    }
    expect(new Set(RIDDLES.map((r) => r.id)).size).toBe(RIDDLES.length);
  });

  it('gives a 20 s answer timer and Wanted +1 for a clang', () => {
    expect(RIDDLE_FILE.config.seconds).toBe(20);
    expect(RIDDLE_FILE.config.wanted).toBe(1);
  });

  it('rejects a riddle with two correct answers, none, or not four', () => {
    const f = (answers: unknown[]) => ({ ...RIDDLE_FILE, riddles: [{ id: 'x', q: 'q', answers }] });
    const a = (text: string, o: object = {}) => ({ text, ...o });
    expect(() => parseRiddles(f([a('1', { correct: true }), a('2', { correct: true }), a('3'), a('4', { absurd: true })]))).toThrow(/exactly one correct/);
    expect(() => parseRiddles(f([a('1'), a('2'), a('3'), a('4', { absurd: true })]))).toThrow(/exactly one correct/);
    expect(() => parseRiddles(f([a('1', { correct: true }), a('2'), a('3', { absurd: true })]))).toThrow(/exactly 4/);
    expect(() => parseRiddles(f([a('1', { correct: true }), a('2'), a('3'), a('4')]))).toThrow(/exactly one absurd/);
  });

  it("the right answer isn't always in the same slot", () => {
    const rng = seededRng('slots');
    const slots = new Set(RIDDLES.map((r) => shuffleAnswers(r, rng).findIndex((x) => x.correct)));
    expect(slots.size).toBeGreaterThan(2);
  });
});

describe('RiddleDeck', () => {
  it('never repeats a riddle until the deck runs out', () => {
    const deck = new RiddleDeck(RIDDLES, seededRng('d'));
    const ids = Array.from({ length: RIDDLES.length }, () => deck.next().id);
    expect(new Set(ids).size).toBe(RIDDLES.length);
  });
});

describe('RiddleLock', () => {
  it('right answer: the lock is solved (and the lock is closed)', () => {
    const { lock, log, wanted, noises } = setup();
    lock.open('h1');
    expect(lock.active).toBe(true);
    expect(lock.answer(rightIndex(lock))).toBe('correct');
    expect(lock.active).toBe(false);
    expect(log).toEqual(['lock:riddle', 'lock:solved']);
    expect(wanted).toEqual([]);
    expect(noises).toEqual([]);
    expect(lock.solved).toBe(1);
  });

  it('wrong answer: a loud clang at the chimney, Wanted +1, then a NEW riddle', () => {
    const { lock, log, wanted, noises } = setup();
    lock.open('h1');
    const first = lock.view!.riddle.id;
    expect(lock.answer(wrongIndex(lock))).toBe('wrong');
    expect(noises).toEqual([{ x: 7, z: 9, radius: CFG.clang.radius, source: 'clang' }]);
    expect(wanted).toEqual([1]);
    expect(lock.answer(0)).toBeNull(); // jammed while the flash plays
    lock.update(0.5);
    expect(lock.active).toBe(true);
    expect(lock.view!.riddle.id).not.toBe(first);
    expect(lock.timeLeft).toBe(20);
    expect(log).toEqual(['lock:riddle', 'lock:wrong', 'lock:riddle']);
  });

  it('running out of time = a wrong answer', () => {
    const { lock, wanted, noises, log } = setup();
    lock.open('h1');
    lock.update(19.9);
    expect(wanted).toEqual([]);
    lock.update(0.2);
    expect(wanted).toEqual([1]);
    expect(noises).toHaveLength(1);
    expect(log).toContain('lock:wrong');
    lock.update(0.5);
    expect(lock.timeLeft).toBe(20);
  });

  it('backing off costs nothing and closes the lock', () => {
    const { lock, wanted, log } = setup();
    lock.open('h1');
    lock.cancel();
    expect(lock.active).toBe(false);
    expect(wanted).toEqual([]);
    expect(log).toEqual(['lock:riddle', 'lock:cancel']);
  });

  it('counts locks "1 OF 3", "2 OF 3"', () => {
    const { lock } = setup(3);
    lock.open('h1');
    expect(lock.view).toMatchObject({ n: 1, total: 3 });
    lock.answer(rightIndex(lock));
    lock.open('h2');
    expect(lock.view).toMatchObject({ n: 2, total: 3 });
  });

  it('lock:open on the bus opens a riddle; debug can force one by id', () => {
    const { bus, lock } = setup();
    bus.emit('lock:open', { houseId: 'h9' });
    expect(lock.houseId).toBe('h9');
    lock.cancel();
    lock.open('debug', 'eight');
    expect(lock.view!.riddle.id).toBe('eight');
  });
});

describe('DeliverySystem with a riddle lock', () => {
  const house = { id: 'h1', x0: 0, z0: 0, x1: 4, z1: 3 };
  const make = (locked: string[]) => {
    const bus = new EventBus();
    const events: string[] = [];
    for (const k of ['lock:open', 'delivery:start'] as const) bus.on(k, () => events.push(k));
    const sys = new DeliverySystem(bus, [house], { range: 1.7, dawnSeconds: 100, prompt: { label: 'x', key: 'E' }, locked });
    sys.update(0.1, 2, 4); // standing at the wall
    return { bus, sys, events };
  };

  it('E at a locked chimney opens the lock, not the delivery; solving it starts the delivery', () => {
    const { bus, sys, events } = make(['h1']);
    sys.interact();
    expect(events).toEqual(['lock:open']);
    expect(sys.locked).toBe(true);
    sys.interact(); // ignored while the lock is open
    expect(events).toEqual(['lock:open']);
    bus.emit('lock:solved', { houseId: 'h1' });
    expect(events).toEqual(['lock:open', 'delivery:start']);
    expect(sys.isLocked('h1')).toBe(false);
  });

  it('backing off frees Santa; the lock stays', () => {
    const { bus, sys, events } = make(['h1']);
    sys.interact();
    bus.emit('lock:cancel', { houseId: 'h1' });
    expect(sys.locked).toBe(false);
    expect(sys.isLocked('h1')).toBe(true);
    sys.update(0.1, 2, 4);
    sys.interact();
    expect(events).toEqual(['lock:open', 'lock:open']);
  });

  it('an unlocked house delivers straight away', () => {
    const { sys, events } = make([]);
    sys.interact();
    expect(events).toEqual(['delivery:start']);
  });
});
