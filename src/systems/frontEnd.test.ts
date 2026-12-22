import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CREDITS, ENDING, INTRO, parseCredits } from './frontEnd';
import { MENUS, parseMenus } from './menusConfig';
import assetsJson from '../data/assets.json';
import menusJson from '../data/menus.json';

const audio = new Set(Object.keys((assetsJson as { audio: Record<string, unknown> }).audio));
const models = new Set(Object.keys((assetsJson as { models: Record<string, unknown> }).models));

describe('intro + ending data', () => {
  it('the intro has the 4 beats of the brief and runs about 20 seconds', () => {
    expect(INTRO.beats.map((b) => b.id)).toEqual(['news', 'poster', 'cabin', 'leave']);
    const total = INTRO.beats.reduce((s, b) => s + b.seconds, 0);
    expect(total).toBeGreaterThanOrEqual(18);
    expect(total).toBeLessThanOrEqual(22);
  });
  it('the intro carries the required lines', () => {
    const all = JSON.stringify(INTRO);
    for (const s of ['WANTED: SANTA CLAUS', 'Reward: generous.', 'Charges: see attached (847 pages).', 'Not this year.', '2.1 BILLION COUNTS OF TRESPASSING', 'UNDECLARED COOKIE INCOME']) expect(all).toContain(s);
  });
  it('the ending has the workshop, sleigh and audit beats with the audit gag', () => {
    expect(ENDING.beats.map((b) => b.id)).toEqual(['fire', 'sleigh', 'audit']);
    const all = JSON.stringify(ENDING);
    expect(all).toContain('NOTICE OF AUDIT');
    expect(all).toContain('NEXT YEAR');
    expect(all).toContain('…Ho ho… no.');
  });
  it('every sound and music id exists in assets.json', () => {
    for (const c of [INTRO, ENDING]) {
      for (const b of c.beats) for (const s of b.sfx) expect(audio.has(s.id), `sfx ${s.id}`).toBe(true);
      if (c.music) expect(audio.has(c.music), `music ${c.music}`).toBe(true);
    }
    expect(audio.has(CREDITS.music)).toBe(true);
  });
  it('captions never outlive their beat and shots have sane field of view', () => {
    for (const c of [INTRO, ENDING]) for (const b of c.beats) {
      for (const cap of b.captions) expect(cap.until).toBeLessThanOrEqual(b.seconds);
      for (const s of b.shots) expect(s.fov).toBeGreaterThan(20);
    }
  });
  it('every model the cinematic sets ask for exists in the registry', () => {
    for (const id of ['santa', 'tax_agent', 'elf', 'wanted_poster', 'fireplace', 'easy_chair', 'milk_cookies', 'fur_rug_round', 'fur_rug_doormat', 'hol_sled', 'hol_reindeer', 'nat_tree_pine_tall_a', 'hol_tree_snow_a', 'candy_cane_tower', 'gift_classic', 'gift_star'])
      expect(models.has(id), id).toBe(true);
  });
});

describe('credits', () => {
  it('lists every pack, track, author and font of docs/CREDITS.md', () => {
    const md = readFileSync(new URL('../../docs/CREDITS.md', import.meta.url), 'utf8');
    const flat = [...CREDITS.sections.flatMap((s) => [s.role, ...s.lines]), ...CREDITS.closing].join('\n').toLowerCase().replace(/[“”]/g, '"');
    const rows = md.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| ---') && !/^\| (Pack|Track)\b/.test(l)).map((l) => l.split('|').map((c) => c.trim()));
    expect(rows.length).toBeGreaterThanOrEqual(21); // 13 Kenney packs + 8 tracks
    for (const [, name, author] of rows) {
      expect(flat, `credit for "${name}"`).toContain(name!.toLowerCase().replace(/\s*\(shorter original\)/, ''));
      // Kenney rows: author "Kenney" is the section header; music rows name the author on the line.
      if (author !== 'Kenney') expect(flat, `author ${author}`).toContain(author!.toLowerCase());
    }
    const fonts = /^Lilita One, Nunito.*$/m.exec(md)![0].replace(/\.$/, '').split(',').map((f) => f.trim().toLowerCase());
    for (const f of fonts) expect(flat, `font ${f}`).toContain(f);
    for (const t of ['three.js', 'vite', 'howler']) expect(flat).toContain(t);
  });
  it('has the brief\'s lines and the funny extras at the end', () => {
    const text = JSON.stringify(CREDITS);
    for (const s of ['Anand R M', 'Slop and Drop (ACM Amrita)', "Krampus appears courtesy of the Bounty Contractors' Union", 'No tax agents were harmed. Several were gift-wrapped.']) expect(text).toContain(s);
    expect(CREDITS.closing[0]).toContain('Krampus');
    expect(CREDITS.closing[1]).toContain('gift-wrapped');
  });
  it('rejects a section without lines', () => {
    expect(() => parseCredits({ ...CREDITS, sections: [{ role: 'x', lines: [] }] })).toThrow(/sections\[0\]\.lines/);
  });
});

describe('menus data', () => {
  it('the How to play card has exactly 3 panels (Outside / Inside / Duels)', () => {
    expect(MENUS.howto.panels.map((p) => p.title)).toEqual(['Outside', 'Inside', 'Duels']);
    expect(() => parseMenus({ ...menusJson, howto: { ...menusJson.howto, panels: menusJson.howto.panels.slice(0, 2) } })).toThrow(/3 panels/);
  });
  it('lists keyboard and touch controls for both input kinds', () => {
    expect(MENUS.controls.keyboard.length).toBeGreaterThan(5);
    expect(MENUS.controls.touch.length).toBeGreaterThan(4);
  });
});
