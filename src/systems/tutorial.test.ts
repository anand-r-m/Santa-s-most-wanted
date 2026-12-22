import { describe, expect, it } from 'vitest';
import { Tutorial, parseTutorial } from './tutorial';
import json from '../data/tutorial.json';

const cfg = parseTutorial(json);
const mk = (touch = false) => {
  const save = { seen: [] as string[], skipped: false, done: false };
  let persisted = 0;
  const t = new Tutorial(cfg, save, () => persisted++, () => touch);
  const shown: (string | null)[] = [];
  t.onShow = (s) => shown.push(s);
  return { t, save, shown, persisted: () => persisted };
};
const run = (t: Tutorial, secs: number) => { for (let i = 0; i < secs * 10; i++) t.update(0.1); };

describe('tutorial', () => {
  it('only runs in its region and shows timed hints once, one at a time', () => {
    const { t, shown, save } = mk();
    t.begin('r2_city');
    run(t, 5);
    expect(shown.filter(Boolean)).toHaveLength(0);
    t.begin('r1_village');
    run(t, 2);
    expect(shown.filter(Boolean)).toEqual([cfg.hints[0]!.text]);
    expect(save.seen).toContain('move');
    t.begin('r1_village');
    run(t, 3);
    expect(shown.filter(Boolean)).toHaveLength(1);
  });
  it('fires triggers only inside their scope and uses the touch text on phones', () => {
    const a = mk(true);
    a.t.begin('r1_village');
    a.t.fire('toy');
    run(a.t, 1);
    expect(a.shown.filter(Boolean)).toHaveLength(0);
    a.t.setScope('interior');
    a.t.fire('toy');
    run(a.t, 1);
    expect(a.shown.filter(Boolean)).toEqual([cfg.hints.find((h) => h.id === 'toys')!.touch]);
  });
  it('skip and finish stop everything and are saved', () => {
    const a = mk();
    a.t.begin('r1_village');
    a.t.skip();
    expect(a.t.active).toBe(false);
    expect(a.save.skipped).toBe(true);
    const b = mk();
    b.t.begin('r1_village');
    b.t.finish();
    expect(b.save.done).toBe(true);
    b.t.fire('enemyNear');
    run(b.t, 5);
    expect(b.shown.filter(Boolean)).toHaveLength(0);
  });
  it('clears the chip when the scope changes (no exterior chip over a duel)', () => {
    const a = mk();
    a.t.begin('r1_village');
    run(a.t, 1.5);
    expect(a.shown.at(-1)).toBe(cfg.hints[0]!.text);
    a.t.setScope('duel');
    expect(a.shown.at(-1)).toBeNull();
  });
  it('a hint dropped before it showed is not marked seen and shows next time', () => {
    const a = mk();
    a.t.begin('r1_village');
    a.t.setScope('interior');
    a.t.fire('toy'); // queued behind nothing: shows after the gap
    run(a.t, 1.5); // toys on screen, tiptoe (after 1 s) queued behind it
    expect(a.save.seen).toContain('toys');
    a.t.setScope('exterior'); // left the house before tiptoe showed
    expect(a.save.seen).not.toContain('tiptoe');
    expect(a.t.wants('tiptoe')).toBe(true);
    a.t.setScope('interior');
    run(a.t, 2);
    expect(a.shown.at(-1)).toBe(cfg.hints.find((h) => h.id === 'tiptoe')!.text);
    expect(a.save.seen).toContain('tiptoe');
  });
  it('rejects a hint with no trigger', () => {
    expect(() => parseTutorial({ ...json, hints: [{ id: 'a', scope: 'duel', text: 'x' }] })).toThrow(/after/);
  });
});
