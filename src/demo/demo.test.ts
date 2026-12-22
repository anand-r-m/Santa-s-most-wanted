import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import assets from '../data/assets.json';
import raw from '../data/demoScript.json';
import { demoMode, demoSave } from './flags';
import { parseDemoScript, SCRIPT } from './script';

const dir = join(__dirname, 'chapters');
const code = readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');

describe('demoScript.json', () => {
  it('uses music that exists', () => {
    const ids = new Set(Object.keys(assets.audio));
    for (const c of SCRIPT.chapters) for (const m of [c.music, ...Object.values(c.shots).map((s) => s.music ?? c.music)]) expect(ids.has(m), `${c.id}: ${m}`).toBe(true);
  });
  it('has code for every shot and line, and text for every shot the code plays', () => {
    const played = new Set([...code.matchAll(/s\.shot\('([^']+)'/g)].map((m) => m[1]!));
    const shots = new Set(SCRIPT.chapters.flatMap((c) => Object.keys(c.shots)));
    expect([...shots].filter((s) => !played.has(s))).toEqual([]);
    expect([...played].filter((s) => !shots.has(s))).toEqual([]);
    const lines = new Set(SCRIPT.chapters.flatMap((c) => Object.values(c.shots).flatMap((s) => Object.keys(s.lines))));
    const used = new Set([...code.matchAll(/s\.(?:say|show|freeze|holdMs)\('([^']+)'/g)].map((m) => m[1]!));
    expect([...lines].filter((l) => !used.has(l))).toEqual([]);
    expect([...used].filter((l) => !lines.has(l))).toEqual([]);
  });
  it('keeps captions short enough for two lines on a phone', () => {
    for (const c of SCRIPT.chapters) for (const s of Object.values(c.shots)) for (const l of Object.values(s.lines)) expect((l.caption ?? '').length).toBeLessThanOrEqual(48);
  });
  it('rejects a label with nothing to point at', () => {
    const bad = structuredClone(raw) as { chapters: { shots: Record<string, unknown> }[] };
    bad.chapters[0]!.shots = { x: { lines: { a: { label: 'Look!', hold: 1 } } } };
    expect(() => parseDemoScript(bad)).toThrow(/no "target"/);
  });
});

describe('demo flag', () => {
  it('is off unless asked for', () => {
    expect(demoMode(new URLSearchParams(''))).toBe('off');
    expect(demoMode(new URLSearchParams('demo=1'))).toBe('menu');
    expect(demoMode(new URLSearchParams('demo=autoplay&cut=short'))).toBe('autoplay');
  });
  it('plays on a save with no tutorial', () => {
    const s = demoSave({ musicVolume: 1, sfxVolume: 1, outline: true, reduceShake: false, showHints: true, difficulty: 'normal' }, ['snowball']);
    expect(s.settings.showHints).toBe(false);
    expect(s.tutorial.skipped).toBe(true);
  });
});
