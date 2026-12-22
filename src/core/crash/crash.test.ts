import { describe, expect, it } from 'vitest';
import { CRASH } from './config';
import { CRASH_KEY, CrashRecorder } from './recorder';
import { Watchdogs, type Snapshot } from './watchdogs';

const ok: Snapshot = { flow: 'region', scenes: ['exterior'], switching: false, change: 1, paused: [], shown: [], hp: 5, dawn: 300, controllable: true, triangles: 5000, flat: false, cover: null };

/** Codes reported while holding one snapshot for `seconds` (1 s samples). */
function hold(s: Partial<Snapshot>, seconds: number, w = new Watchdogs(CRASH.watchdog)): string[] {
  const out: string[] = [];
  for (let i = 0; i < seconds; i++) out.push(...w.step(1, { ...ok, ...s }).map((x) => x.code));
  return out;
}

describe('watchdogs', () => {
  it('healthy play never reports', () => {
    expect(hold({}, 120)).toEqual([]);
    expect(hold({ flow: 'home', scenes: ['home'], controllable: null }, 120)).toEqual([]);
    expect(hold({ flow: 'summary', scenes: ['summary'], controllable: null, triangles: null, flat: null }, 120)).toEqual([]);
  });
  it('blank render, flat canvas and a stuck cover (bug S01: the white arrest flash)', () => {
    expect(hold({ triangles: 0 }, 3)).toEqual(['blank-render']);
    expect(hold({ flat: true }, 3)).toEqual(['blank-canvas']);
    expect(hold({ cover: 'arrest-flash', paused: ['arrest'], shown: ['arrest'] }, 8)).toEqual(['blank-cover']);
    expect(hold({ cover: 'fade-layer' }, 2)).toEqual([]);
    expect(hold({ cover: 'fade-layer', paused: ['menu'], shown: ['menu'] }, 60)).toEqual([]);
  });
  it('flow and scene disagree', () => {
    expect(hold({ flow: 'home' }, 4)).toEqual(['flow-mismatch']);
    expect(hold({ flow: 'home', switching: true }, 10)).toEqual([]);
    expect(hold({ scenes: [] }, 4)).toEqual(['flow-mismatch']);
  });
  it('0 cookies without an arrest; fine once the arrest screen is up', () => {
    expect(hold({ hp: 0 }, 8)).toEqual(['no-arrest']);
    expect(hold({ hp: 0, paused: ['arrest'], shown: ['arrest'] }, 60)).toEqual([]);
  });
  it('paused by a screen that is not there', () => {
    expect(hold({ paused: ['arrest'] }, 4)).toEqual(['stuck-pause-arrest']);
  });
  it('soft-lock: 20 s without control; a change or a pause does not count', () => {
    expect(hold({ controllable: false }, 19)).toEqual([]);
    expect(hold({ controllable: false }, 25)).toEqual(['soft-lock']);
    expect(hold({ controllable: false, paused: ['menu'], shown: ['menu'] }, 60)).toEqual([]);
    const w = new Watchdogs(CRASH.watchdog);
    hold({ controllable: false }, 15, w);
    expect(hold({ controllable: false, change: 2 }, 15, w)).toEqual([]);
  });
  it('the dawn timer running while paused', () => {
    const w = new Watchdogs(CRASH.watchdog);
    const codes: string[] = [];
    for (let i = 0; i < 6; i++) codes.push(...w.step(1, { ...ok, dawn: 300 - i, paused: ['menu'], shown: ['menu'] }).map((x) => x.code));
    expect(codes).toEqual(['dawn-while-paused']);
  });
});

describe('crash recorder', () => {
  it('keeps the last events, the state, and one entry per distinct failure, in a bounded ring', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const r = new CrashRecorder(() => ({ flow: 'region', scenes: ['exterior'] }), { events: 3, logs: 2 }, storage);
    for (let i = 0; i < 5; i++) r.event('wanted:add', { amount: i });
    r.event('player:moved', { x: 1 });
    expect(r.report('error', 'frame', new Error('boom'))).not.toBeNull();
    expect(r.report('error', 'frame', new Error('boom'))).toBeNull();
    expect(r.failures[0]).toMatchObject({ message: 'boom', flow: 'region', scenes: ['exterior'] });
    expect(r.failures[0]!.events).toHaveLength(3);
    for (const m of ['b', 'c', 'd']) r.report('watchdog', 'x', m);
    expect((JSON.parse(mem.get(CRASH_KEY)!) as { message: string }[]).map((f) => f.message)).toEqual(['c', 'd']);
  });
  it('survives circular payloads and a throwing storage', () => {
    const r = new CrashRecorder(() => { throw new Error('x'); }, { events: 3, logs: 2 }, { getItem: () => { throw new Error('blocked'); }, setItem() {}, removeItem() {} });
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    r.event('duel:start', loop);
    expect(r.report('error', 'a', 'b')).not.toBeNull();
  });
});
