/**
 * Seeded variation of a room template: which template a house uses, the furniture in each slot,
 * which toy spots get which toys, and the parent's patrol route. Same seed → same house every visit.
 * Pure logic.
 */
import { pickOne, seededRng, shuffled } from '../core/rng';
import type { Grid } from './grid';
import { footprintCentre, roomGrid, type FurnitureSlot, type RoomTemplate } from './roomTemplate';

export interface PlacedFurniture {
  slotId: string;
  model: string;
  x: number;
  z: number;
  /** Radians. */
  rotY: number;
  scale: number;
  top: number;
  light: boolean;
}

export interface PlacedToy {
  id: string;
  model: string;
  x: number;
  z: number;
  rotY: number;
}

export interface RoomPlan {
  template: RoomTemplate;
  seed: string;
  furniture: PlacedFurniture[];
  toys: PlacedToy[];
  /** Tile centres. */
  patrol: { x: number; z: number }[];
  /** Milk & cookies position (on top of the cookies slot), or null if the template has none. */
  cookies: { x: number; y: number; z: number } | null;
  grid: Grid;
}

const DEG = Math.PI / 180;
const centre = (t: [number, number]) => ({ x: t[0] + 0.5, z: t[1] + 0.5 });

/** The house's own `room` if it names one; otherwise a seeded pick among all templates. */
export function pickTemplate(templates: Record<string, RoomTemplate>, roomId: string | undefined, seed: string, fallback: string): RoomTemplate {
  if (roomId) {
    const t = templates[roomId];
    if (!t) throw new Error(`Unknown room template "${roomId}" (have: ${Object.keys(templates).join(', ')})`);
    return t;
  }
  const ids = Object.keys(templates).sort();
  if (ids.length === 0) throw new Error('No room templates in data/rooms');
  return templates[pickOne(ids, seededRng(`${seed}:template`))] ?? templates[fallback]!;
}

export function planRoom(t: RoomTemplate, seed: string): RoomPlan {
  const rng = seededRng(`${t.id}:${seed}`);
  const chosen = new Map<FurnitureSlot, FurnitureSlot['options'][number]>();
  for (const s of t.slots) chosen.set(s, pickOne(s.options, rng));
  const furniture: PlacedFurniture[] = [];
  let cookies: RoomPlan['cookies'] = null;
  for (const s of t.slots) {
    const op = chosen.get(s)!;
    if (!op.model) continue;
    const c = footprintCentre(s);
    furniture.push({ slotId: s.id, model: op.model, x: c.x, z: c.z, rotY: (s.rotY + op.rotY) * DEG, scale: op.scale, top: op.top, light: s.light });
    if (s.cookies) cookies = { x: c.x, y: op.top, z: c.z };
  }
  const [lo, hi] = t.toys.count;
  const n = lo + Math.floor(rng() * (hi - lo + 1));
  const toys = shuffled(t.toys.spots, rng).slice(0, n).map((sp, i): PlacedToy => ({
    id: `toy${i}`,
    model: pickOne(t.toys.models, rng),
    // A little offset inside the tile so they don't sit on a perfect grid.
    x: sp[0] + 0.3 + rng() * 0.4,
    z: sp[1] + 0.3 + rng() * 0.4,
    rotY: rng() * Math.PI * 2,
  }));
  const patrol = pickOne(t.patrols, rng).map(centre);
  const grid = roomGrid(t, (s) => chosen.get(s)?.model != null);
  return { template: t, seed, furniture, toys, patrol, cookies, grid };
}
