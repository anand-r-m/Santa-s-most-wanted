import { describe, expect, it } from 'vitest';
import { captionsAt, coverAmount, ease, parseCinematic, poseAt, Timeline, type BeatDef } from './cinematic';

const raw = {
  music: 'm',
  beats: [
    { id: 'a', seconds: 2, cover: 'black', shots: [{ from: [0, 0, 0], to: [10, 0, 0], look: [0, 0, 1] }], captions: [{ at: 0.5, until: 1.5, text: 'hi' }], sfx: [{ at: 1, id: 'ding' }] },
    { id: 'b', seconds: 3, shots: [{ at: 0, from: [0, 0, 0], look: [0, 0, 0], ease: 'linear' }, { at: 1, from: [1, 1, 1], look: [0, 0, 0] }], captions: [], sfx: [{ at: 0, id: 'swish' }] },
  ],
  params: { n: 2 },
  text: { x: 'y' },
};

describe('parseCinematic', () => {
  it('parses beats, shots, captions, sfx and params', () => {
    const c = parseCinematic(raw, 't.json');
    expect(c.beats.map((b) => b.id)).toEqual(['a', 'b']);
    expect(c.beats[0]!.cover).toBe('black');
    expect(c.beats[1]!.cover).toBe('none');
    expect(c.params.n).toBe(2);
    expect(c.text.x).toBe('y');
    expect(c.beats[0]!.shots[0]!.ease).toBe('inOut');
    expect(c.beats[0]!.captions[0]!.until).toBe(1.5);
    expect(c.beats[1]!.captions).toEqual([]);
  });
  it('rejects broken data with a path in the message', () => {
    expect(() => parseCinematic({ beats: [] }, 't.json')).toThrow(/at least one beat/);
    expect(() => parseCinematic({ beats: [{ id: 'a', seconds: 1, cover: 'red' }] }, 't.json')).toThrow(/cover/);
    expect(() => parseCinematic({ beats: [{ id: 'a', seconds: 1 }, { id: 'a', seconds: 1 }] }, 't.json')).toThrow(/duplicate/);
    expect(() => parseCinematic({ beats: [{ id: 'a', seconds: 4, shots: [{ at: 1, from: [0, 0, 0], look: [0, 0, 0] }] }] }, 't.json')).toThrow(/start at 0/);
    expect(() => parseCinematic({ beats: [{ id: 'a', seconds: 4, shots: [{ from: [0, 0, 0], look: [0, 0, 0] }, { at: 0, from: [0, 0, 0], look: [0, 0, 0] }] }] }, 't.json')).toThrow(/time order/);
  });
});

describe('ease + poseAt', () => {
  it('eases stay in 0..1 and hit the ends', () => {
    for (const e of ['linear', 'in', 'out', 'inOut'] as const) {
      expect(ease(e, 0)).toBe(0);
      expect(ease(e, 1)).toBe(1);
      expect(ease(e, -3)).toBe(0);
      expect(ease(e, 9)).toBe(1);
    }
    expect(ease('inOut', 0.5)).toBeCloseTo(0.5);
  });
  it('interpolates a shot across the whole beat and switches shots on time', () => {
    const c = parseCinematic(raw, 't.json');
    expect(poseAt(c.beats[0]!, 0)!.pos).toEqual([0, 0, 0]);
    expect(poseAt(c.beats[0]!, 1)!.pos[0]).toBeCloseTo(5);
    expect(poseAt(c.beats[0]!, 2)!.pos[0]).toBeCloseTo(10);
    const b = c.beats[1]!;
    expect(poseAt(b, 0.5)!.pos).toEqual([0, 0, 0]); // shot 1 holds its single pose (to defaults to from)
    expect(poseAt(b, 1)!.pos).toEqual([1, 1, 1]); // the cut
    expect(poseAt({ ...b, shots: [] }, 1)).toBeNull();
  });
});

describe('captions and cover', () => {
  const beats = parseCinematic(raw, 't.json').beats;
  it('captions show between at and until', () => {
    expect(captionsAt(beats[0]!, 0.4)).toHaveLength(0);
    expect(captionsAt(beats[0]!, 0.5)).toHaveLength(1);
    expect(captionsAt(beats[0]!, 1.5)).toHaveLength(0);
  });
  it('a cover fades out at the end of its beat and back in at the start of the next', () => {
    expect(coverAmount(beats, 0, 0.5, 0.25).amount).toBe(0);
    expect(coverAmount(beats, 0, 1.875, 0.25)).toEqual({ amount: 0.5, colour: 'black' });
    expect(coverAmount(beats, 1, 0.125, 0.25)).toEqual({ amount: 0.5, colour: 'black' });
    expect(coverAmount(beats, 1, 1, 0.25).amount).toBe(0);
  });
});

describe('Timeline', () => {
  const beats: BeatDef[] = parseCinematic(raw, 't.json').beats;
  it('walks the beats once, fires each sound cue once, and finishes', () => {
    const tl = new Timeline(beats);
    expect(tl.total).toBe(5);
    const entered: number[] = [];
    const sfx: string[] = [];
    let finished = 0;
    for (let i = 0; i < 70; i++) {
      const r = tl.step(0.1);
      entered.push(...r.entered);
      sfx.push(...r.sfx);
      if (r.finished) finished++;
    }
    expect(entered).toEqual([0, 1]);
    expect(sfx).toEqual(['ding', 'swish']);
    expect(finished).toBe(1);
    expect(tl.done).toBe(true);
  });
  it('reports the beat, the time inside it and progress', () => {
    const tl = new Timeline(beats);
    tl.step(2.5);
    const a = tl.at();
    expect(a.index).toBe(1);
    expect(a.local).toBeCloseTo(0.5);
    expect(a.k).toBeCloseTo(0.5 / 3);
  });
  it('skipToEnd finishes at once and fires no sounds', () => {
    const tl = new Timeline(beats);
    tl.step(0.1);
    const r = tl.skipToEnd();
    expect(r.finished).toBe(true);
    expect(r.sfx).toEqual([]);
    expect(tl.done).toBe(true);
    expect(tl.step(1)).toEqual({ entered: [], sfx: [], finished: false });
    expect(tl.at().index).toBe(1);
  });
});
