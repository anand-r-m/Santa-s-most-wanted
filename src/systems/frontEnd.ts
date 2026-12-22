/** The parsed front-end data: intro, ending (cinematics) and credits. Pure parse; the scenes read these constants. */
import { V, type Json } from '../data/validate';
import { parseCinematic } from './cinematic';
import introJson from '../data/intro.json';
import endingJson from '../data/ending.json';
import creditsJson from '../data/credits.json';

export const INTRO = parseCinematic(introJson, 'intro.json');
export const ENDING = parseCinematic(endingJson, 'ending.json');

export interface CreditsSection { role: string; lines: string[] }
export interface CreditsConfig {
  music: string;
  /** px / second at 100% UI scale. */
  scrollSpeed: number;
  fastFactor: number;
  title: string[];
  skipLabel: string;
  holdHint: string;
  sections: CreditsSection[];
  closing: string[];
  theEnd: string;
  assetNote: string;
}

export function parseCredits(raw: Json, file = 'credits.json'): CreditsConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const strs = (x: Json, p: string): string[] => v.arr(x, p).map((s, i) => v.str(s, `${p}[${i}]`));
  return {
    music: v.str(o.music, 'music'),
    scrollSpeed: v.num(o.scrollSpeed, 'scrollSpeed', 5, 400),
    fastFactor: v.num(o.fastFactor, 'fastFactor', 1, 10),
    title: strs(o.title, 'title'),
    skipLabel: v.str(o.skipLabel, 'skipLabel'),
    holdHint: v.str(o.holdHint, 'holdHint'),
    sections: v.arr(o.sections, 'sections').map((s, i) => {
      const d = v.obj(s, `sections[${i}]`);
      const lines = strs(d.lines, `sections[${i}].lines`);
      if (lines.length === 0) v.fail(`sections[${i}].lines`, 'needs at least one line');
      return { role: v.str(d.role, `sections[${i}].role`), lines };
    }),
    closing: strs(o.closing, 'closing'),
    theEnd: v.str(o.theEnd, 'theEnd'),
    assetNote: v.str(o.assetNote, 'assetNote'),
  };
}

export const CREDITS = parseCredits(creditsJson);
