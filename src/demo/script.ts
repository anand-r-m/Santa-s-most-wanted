/** data/demoScript.json: every caption, callout, label, hold time and music cue of the demo video. Pure. */
import json from '../data/demoScript.json';
import { V, type Json } from '../data/validate';

export interface Line {
  /** Big text at the bottom. */
  caption?: string;
  /** What the ring points at: a CSS selector, or @name for a point in the 3D world. */
  target?: string;
  label?: string;
  /** Put the label over the target instead of under it. */
  above: boolean;
  /** Seconds on screen. */
  hold: number;
}
export interface Shot { short: boolean; music?: string; lines: Record<string, Line> }
export interface Chapter { id: string; title: string; sub: string; short: boolean; music: string; shots: Record<string, Shot> }
export interface DemoScript {
  seed: number;
  cardSeconds: number;
  /** Hold times are multiplied by this in the short cut. */
  shortHold: number;
  end: { cta: string; url: string; credit: string };
  chapters: Chapter[];
}

export function parseDemoScript(raw: Json, file = 'demoScript.json'): DemoScript {
  const v = new V(file);
  const o = v.obj(raw, 'root');
  const seen = new Set<string>();
  const chapters = v.arr(o.chapters, 'chapters').map((c, i): Chapter => {
    const p = `chapters[${i}]`, x = v.obj(c, p);
    const id = v.str(x.id, `${p}.id`);
    if (seen.has(id)) v.fail(`${p}.id`, `"${id}" is used twice`);
    seen.add(id);
    const shots: Record<string, Shot> = {};
    for (const [sid, s] of Object.entries(v.obj(x.shots, `${p}.shots`))) {
      const sp = `${p}.shots.${sid}`, so = v.obj(s, sp);
      const lines: Record<string, Line> = {};
      for (const [lid, l] of Object.entries(v.obj(so.lines ?? {}, `${sp}.lines`))) {
        const lp = `${sp}.lines.${lid}`, lo = v.obj(l, lp);
        const line: Line = { caption: v.optStr(lo.caption, `${lp}.caption`), target: v.optStr(lo.target, `${lp}.target`), label: v.optStr(lo.label, `${lp}.label`), above: v.optBool(lo.above, `${lp}.above`, false), hold: v.num(lo.hold, `${lp}.hold`, 0, 20) };
        if (!line.caption && !line.label) v.fail(lp, 'needs a "caption" or a "label"');
        if (line.label && !line.target) v.fail(lp, 'has a "label" but no "target"');
        lines[lid] = line;
      }
      shots[sid] = { short: v.optBool(so.short, `${sp}.short`, false), music: v.optStr(so.music, `${sp}.music`), lines };
    }
    return { id, title: v.optStr(x.title, `${p}.title`) ?? '', sub: v.optStr(x.sub, `${p}.sub`) ?? '', short: v.optBool(x.short, `${p}.short`, false), music: v.str(x.music, `${p}.music`), shots };
  });
  const e = v.obj(o.end, 'end');
  return {
    seed: v.num(o.seed, 'seed'), cardSeconds: v.num(o.cardSeconds, 'cardSeconds', 0.3, 5), shortHold: v.num(o.shortHold, 'shortHold', 0.3, 1),
    end: { cta: v.str(e.cta, 'end.cta'), url: v.str(e.url, 'end.url'), credit: v.str(e.credit, 'end.credit') }, chapters,
  };
}

export const SCRIPT = parseDemoScript(json);
