/** Arrest report content (data/arrestCharges.json): parsing + the pure helpers the screen uses. */
import { V, type Json } from '../data/validate';

export interface ArrestTypeText {
  officer: string;
  charges: string[];
  /** Overrides the global locations (e.g. interiors). */
  locations?: string[];
}

export interface ArrestConfig {
  form: string;
  title: string;
  stamp: string;
  subject: string;
  placard: [string, string];
  labels: { subject: string; arrestedBy: string; location: string; time: string; charge: string; extra: string };
  retry: string;
  quit: string;
  date: string;
  night: { startHour: number; endHour: number };
  locations: string[];
  types: Record<string, ArrestTypeText>;
}

export function parseArrest(raw: Json, file = 'arrestCharges.json'): ArrestConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const l = v.obj(o.labels, 'labels');
  const lab = (k: string) => v.str(l[k], `labels.${k}`);
  const pl = v.arr(o.placard, 'placard').map((s, i) => v.str(s, `placard[${i}]`));
  if (pl.length !== 2) v.fail('placard', 'must have 2 lines');
  const n = v.obj(o.night, 'night');
  const types: Record<string, ArrestTypeText> = {};
  for (const [id, t] of Object.entries(v.obj(o.types, 'types'))) {
    const to = v.obj(t, `types.${id}`);
    const charges = v.arr(to.charges, `types.${id}.charges`).map((c, i) => v.str(c, `types.${id}.charges[${i}]`));
    if (charges.length === 0) v.fail(`types.${id}.charges`, 'needs at least one charge');
    const locs = to.locations === undefined ? undefined : v.arr(to.locations, `types.${id}.locations`).map((c, i) => v.str(c, `types.${id}.locations[${i}]`));
    if (locs && locs.length === 0) v.fail(`types.${id}.locations`, 'needs at least one location (or leave it out)');
    types[id] = { officer: v.str(to.officer, `types.${id}.officer`), charges, locations: locs };
  }
  const locations = v.arr(o.locations, 'locations').map((s, i) => v.str(s, `locations[${i}]`));
  if (locations.length === 0) v.fail('locations', 'needs at least one');
  return {
    form: v.str(o.form, 'form'),
    title: v.str(o.title, 'title'),
    stamp: v.str(o.stamp, 'stamp'),
    subject: v.str(o.subject, 'subject'),
    placard: [pl[0]!, pl[1]!],
    labels: {
      subject: lab('subject'), arrestedBy: lab('arrestedBy'), location: lab('location'),
      time: lab('time'), charge: lab('charge'), extra: lab('extra'),
    },
    retry: v.str(o.retry, 'retry'),
    quit: v.str(o.quit, 'quit'),
    date: v.str(o.date, 'date'),
    night: { startHour: v.num(n.startHour, 'night.startHour', 0, 23), endHour: v.num(n.endHour, 'night.endHour', 0, 23) },
    locations,
    types,
  };
}

export function pick<T>(list: T[], rng: () => number): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
}

/** A charge for whoever caught Santa (falls back to the first type with charges). */
export function chargeFor(cfg: ArrestConfig, type: string, rng: () => number): { officer: string; charge: string } {
  const t = cfg.types[type] ?? Object.values(cfg.types)[0]!;
  return { officer: t.officer, charge: pick(t.charges, rng) };
}

/** Where it happened: the arresting type's own locations, else the global list. */
export function locationFor(cfg: ArrestConfig, type: string, rng: () => number): string {
  return pick(cfg.types[type]?.locations ?? cfg.locations, rng);
}

/** Night progress 0 (start) → 1 (dawn) as a clock string, e.g. "03:12 AM". */
export function nightClock(progress: number, startHour: number, endHour: number): string {
  const span = ((endHour - startHour + 24) % 24) * 60;
  const mins = Math.round(startHour * 60 + Math.min(1, Math.max(0, progress)) * span) % (24 * 60);
  const h24 = Math.floor(mins / 60), m = mins % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}
