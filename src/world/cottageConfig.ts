/** data/cottages.json: the cabin-kit cottage variants (pure parse + footprint maths). */
import { V, type Json } from '../data/validate';

export const PIECES: Record<string, string> = {
  window_a: 'hol_cabin_window_a',
  window_b: 'hol_cabin_window_b',
  window_large: 'hol_cabin_window_large',
  door: 'hol_cabin_door_rotate',
  wall: 'hol_cabin_wall',
  wreath_wall: 'hol_cabin_wall_wreath',
};
export const ROOF = { snow: 'hol_cabin_roof_snow', plain: 'hol_cabin_roof' } as const;
export const GABLE = 'hol_cabin_wall_roof';
export const CORNER = 'hol_cabin_corner_logs';
export const FENCE = 'hol_cabin_fence';
export const WREATH = 'hol_wreath_decorated';
export const LANTERN = 'hol_lantern';

export interface CottageVariant {
  id: string;
  width: number;
  front: string[];
  back: string[];
  left: string;
  right: string;
  roof: keyof typeof ROOF;
  roofTint: string;
  wallTint: string;
  porch: boolean;
  wreath: boolean;
  lantern: boolean;
  lights: string[] | null;
}

export interface CottagesFile {
  unit: number;
  glow: { out: number; y: number; size: [number, number] };
  variants: Record<string, CottageVariant>;
}

export function parseCottages(raw: Json, file = 'cottages.json'): CottagesFile {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const piece = (x: Json, p: string): string => {
    const s = v.str(x, p);
    if (!PIECES[s]) v.fail(p, `unknown piece "${s}" (have ${Object.keys(PIECES).join(', ')})`);
    return s;
  };
  const variants: Record<string, CottageVariant> = {};
  for (const [id, vr] of Object.entries(v.obj(o.variants, 'variants'))) {
    const p = `variants.${id}`;
    const c = v.obj(vr, p);
    const width = v.num(c.width, `${p}.width`, 1, 6);
    if (!Number.isInteger(width)) v.fail(`${p}.width`, 'must be a whole number of pieces');
    const row = (x: Json, q: string) => {
      const r = v.arr(x, q).map((s, i) => piece(s, `${q}[${i}]`));
      if (r.length !== width) v.fail(q, `needs ${width} pieces (= width), has ${r.length}`);
      return r;
    };
    const front = row(c.front, `${p}.front`);
    if (id !== 'shed' && !front.includes('door') && !front.includes('wreath_wall')) v.fail(`${p}.front`, 'a cottage needs a door');
    const roof = v.str(c.roof ?? 'snow', `${p}.roof`);
    if (roof !== 'snow' && roof !== 'plain') v.fail(`${p}.roof`, 'must be snow or plain');
    variants[id] = {
      id, width, front, back: row(c.back, `${p}.back`), left: piece(c.left, `${p}.left`), right: piece(c.right, `${p}.right`),
      roof: roof as CottageVariant['roof'], roofTint: v.color(c.roofTint ?? '#FFFFFF', `${p}.roofTint`), wallTint: v.color(c.wallTint ?? '#FFFFFF', `${p}.wallTint`),
      porch: v.optBool(c.porch, `${p}.porch`, false), wreath: v.optBool(c.wreath, `${p}.wreath`, false), lantern: v.optBool(c.lantern, `${p}.lantern`, false),
      lights: c.lights === null || c.lights === undefined ? null : v.arr(c.lights, `${p}.lights`).map((s, i) => v.color(s, `${p}.lights[${i}]`)),
    };
  }
  const g = v.obj(o.glow, 'glow');
  return { unit: v.num(o.unit, 'unit', 0.5), glow: { out: v.num(g.out, 'glow.out'), y: v.num(g.y, 'glow.y', 0), size: v.vec2(g.size, 'glow.size') }, variants };
}

/** Footprint in tiles for a variant at a rotation (0/180 → [2w, 3]; 90/270 → [3, 2w]). */
export function cottageFootprint(c: CottageVariant, rotY: number): [number, number] {
  const quarter = Math.round(rotY / 90) % 2 !== 0;
  return quarter ? [3, 2 * c.width] : [2 * c.width, 3];
}
