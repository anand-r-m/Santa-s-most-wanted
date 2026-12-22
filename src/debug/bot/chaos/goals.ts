/**
 * Goals: every 20–40 s the bot wants something else, so all regions, interiors, duels, the boss and the menus get visited.
 * Debug shortcuts only arrange the situation; playing it out is left to the random real input (play.ts).
 */
import type { Driver } from '../driver';
import type { Hands } from './hands';
import type { Journal, Rand } from './log';

export const REGIONS = ['r1_village', 'r2_city', 'r3_kerala', 'r4_pole'] as const;
export type Point = readonly [number, number];
export type DuelPlan = 'win' | 'lose' | 'escape' | 'natural';

/** What play.ts should do for the current goal. */
export interface Plan {
  /** Where to walk in the current scene (null = wander). */
  target(): Point | null;
  /** Press interact often once there. */
  interact?: boolean;
  duel?: DuelPlan;
}

export interface GoalCtx {
  d: Driver;
  r: Rand;
  log: Journal;
  hands: Hands;
}

const WANDER: Plan = { target: () => null };

/* eslint-disable @typescript-eslint/no-explicit-any -- set-up shortcuts reach into scene internals */
export const ext = (d: Driver): any => (d.on('exterior') ? d.exterior : null);
export const inside = (d: Driver): any => (d.on('interior') ? d.interior : null);

const flow = (c: GoalCtx, e: unknown) => c.d.g.bus.emit('flow:event', e as never);

async function enterRegion(c: GoalCtx, id: string = c.r.pick(REGIONS)): Promise<void> {
  c.hands.release();
  c.log.note(`shortcut: enter ${id}`);
  if (c.r.chance(0.6)) {
    c.d.g.progress.unlockAllAbilities();
    c.d.g.progress.persist();
  }
  c.d.setup.jumpToRegion(id);
  await c.d.until(() => c.d.flowName === 'region' && c.d.on('exterior'), 30000, `the exterior of ${id}`);
  await c.d.wait(700);
}

/** Stay in the running region when there is one (more natural than a fresh night every goal). */
async function region(c: GoalCtx, ids: readonly string[] = REGIONS): Promise<void> {
  const s = c.d.g.flow.state;
  if (s.name === 'region' && ids.includes(s.regionId) && c.d.on('exterior') && !c.d.pauses().length && c.r.chance(0.5)) return;
  await enterRegion(c, c.r.pick(ids));
}

const calm = (c: GoalCtx, p: number) => c.d.exterior && c.d.setup.calm(c.r.chance(p));

/** A point beside one of the region's target houses (a chimney still waiting, if any). */
function houseSpot(c: GoalCtx): Point | null {
  const e = ext(c.d);
  if (!e) return null;
  const houses = e.level.houses.filter((h: any) => h.target);
  if (!houses.length) return null;
  const h: any = c.r.pick(houses);
  return c.r.pick<Point>([
    [h.tile[0] + h.size[0] / 2, h.tile[1] + h.size[1] + 0.5], [h.tile[0] + h.size[0] / 2, h.tile[1] - 0.5],
    [h.tile[0] - 0.5, h.tile[1] + h.size[1] / 2], [h.tile[0] + h.size[0] + 0.5, h.tile[1] + h.size[1] / 2],
  ]);
}

const centre = (t: [number, number]): Point => [t[0] + 0.5, t[1] + 0.5];

/** Into a house: wait beside the chimney pressing interact (riddles open and get random answers). */
async function toHouse(c: GoalCtx): Promise<Plan> {
  await region(c, REGIONS.slice(0, 3));
  calm(c, 0.85);
  let spot = houseSpot(c);
  let changed = performance.now();
  let inner: Point | null = null;
  return {
    interact: true,
    target: () => {
      const i = inside(c.d);
      if (i) {
        if (!inner || performance.now() - changed > 5000) {
          changed = performance.now();
          const spots: (readonly [Point | null, number])[] = [
            [i.plan.letter ? [i.plan.letter.x, i.plan.letter.z] : null, 3], [[i.built.drop.x, i.built.drop.z], 3], [[i.spawn.x, i.spawn.z], 1.5],
            [i.plan.cookies ? [i.plan.cookies.x, i.plan.cookies.z] : null, 1], [[i.stealth.parent.x, i.stealth.parent.z], 0.6],
            [[i.stealth.wake.x, i.stealth.wake.z], 1],
          ];
          inner = c.r.weighted(spots.filter(([p]) => p));
        }
        return inner;
      }
      if (performance.now() - changed > 12000) {
        changed = performance.now();
        spot = houseSpot(c);
      }
      return spot;
    },
  };
}

export const GOALS: Record<string, (c: GoalCtx) => Promise<Plan>> = {
  async explore(c) {
    await region(c);
    calm(c, 0.3);
    return WANDER;
  },
  house: toHouse,
  async kid(c) {
    const plan = await toHouse(c);
    let woke = false;
    return {
      ...plan,
      target: () => {
        const i = inside(c.d);
        if (i && !woke && i.flow.controllable) {
          woke = true;
          if (c.r.chance(0.8)) {
            c.log.note('shortcut: the kid wakes');
            i.stealth.wake.value = 1;
            i.stealth.wake.woke = true;
          }
        }
        return plan.target();
      },
    };
  },
  async parent(c) {
    const plan = await toHouse(c);
    return {
      interact: true,
      target: () => {
        const i = inside(c.d);
        if (!i) return plan.target();
        i.stealth.undetectable = false;
        return [i.stealth.parent.x, i.stealth.parent.z];
      },
    };
  },
  async duel(c) {
    await region(c);
    const plan = c.r.weighted<DuelPlan>([['win', 3], ['lose', 2], ['escape', 2], ['natural', 2]]);
    const e = ext(c.d);
    if (!e) return WANDER;
    calm(c, 0);
    if (plan === 'lose') c.d.setup.setCookies(1);
    const type = c.r.pick(['tax_agent', 'security_guard', 'elite_agent']);
    c.log.note(`shortcut: spawn ${type} (${plan})`);
    c.d.setup.god(plan === 'win' || plan === 'escape');
    c.d.setup.spawnNearSanta(type);
    if (c.r.chance(0.3)) c.d.setup.spawnNearSanta(c.r.pick(['tax_agent', 'security_guard']), 1.4);
    return { target: () => null, duel: plan };
  },
  async boss(c) {
    await enterRegion(c, 'r4_pole');
    const plan = c.r.weighted<DuelPlan>([['win', 3], ['lose', 2], ['natural', 2]]);
    c.log.note(`shortcut: Krampus (${plan})`);
    if (plan === 'win') c.d.setup.god(true);
    ext(c.d).startKrampusBoss();
    return { target: () => null, duel: plan };
  },
  async elves(c) {
    await enterRegion(c, 'r4_pole');
    calm(c, 0.8);
    const e = ext(c.d);
    let spot: Point | null = null, changed = 0;
    return {
      interact: true,
      target: () => {
        if (performance.now() - changed > 7000) {
          changed = performance.now();
          const elf: any = e.level.elves.length ? c.r.pick(e.level.elves) : null;
          spot = elf ? centre(elf.tile ?? elf.pos) : null;
          if (e.level.bossGate && c.r.chance(0.2)) spot = centre(e.level.bossGate.yardTile);
        }
        return spot;
      },
    };
  },
  /** Rooftop jumps / ziplines and the ferries. */
  async travel(c) {
    await region(c, ['r2_city', 'r3_kerala']);
    calm(c, 0.7);
    const e = ext(c.d);
    const ends: Point[] = e ? [...e.level.jumps, ...e.level.ferries].flatMap((j: any) => [centre(j.from), centre(j.to)]) : [];
    let spot: Point | null = null, changed = 0;
    return {
      interact: true,
      target: () => {
        if (performance.now() - changed > 6000) {
          changed = performance.now();
          spot = ends.length ? c.r.pick(ends) : null;
        }
        return spot;
      },
    };
  },
  async dawn(c) {
    const plan = c.r.chance(0.4) ? await toHouse(c) : await GOALS[c.r.pick(['explore', 'duel'])]!(c);
    c.hands.later(c.r.range(1000, 12000), () => {
      if (!c.d.exterior) return;
      c.log.note('shortcut: dawn is near');
      c.d.setup.setDawn(c.r.range(0.5, 6));
    });
    return plan;
  },
  async home(c) {
    c.log.note('shortcut: home');
    flow(c, { type: 'toHome' });
    c.hands.bias = { '.home-play': 0.15, '.level-card': 0.3 };
    return WANDER;
  },
  async summary(c) {
    const id = c.r.pick(REGIONS);
    c.log.note(`shortcut: summary of ${id}`);
    const gifts = [{ houseId: 'h1', kid: 'Arjun', wantedId: 'telescope', gotId: 'socks', correct: false, line: 'Arjun wanted a telescope. Arjun got socks.' }];
    flow(c, { type: 'forceComplete', result: { regionId: id, delivered: 5, total: 5, secondsLeft: 90, dawnSeconds: 360, right: 4, gifts, spotted: 1, woken: 0, duelsWon: 1, elves: id === 'r4_pole' ? 5 : 0 } });
    return WANDER;
  },
  async draft(c) {
    flow(c, { type: 'goto', to: 'draft' });
    return WANDER;
  },
  async ending(c) {
    flow(c, { type: 'goto', to: 'ending' });
    return WANDER;
  },
  async credits(c) {
    flow(c, { type: 'goto', to: 'credits' });
    return WANDER;
  },
  async intro(c) {
    flow(c, { type: 'goto', to: 'intro' });
    return WANDER;
  },
};

/** How often each goal comes up per shuffled deck. */
const DECK: Record<string, number> = { explore: 2, house: 3, kid: 2, parent: 1, duel: 4, boss: 2, elves: 1, travel: 2, dawn: 2, home: 2, summary: 1, draft: 1, ending: 1, credits: 1, intro: 1 };

export function deck(r: Rand): () => string {
  let cards: string[] = [];
  return () => {
    if (!cards.length) cards = Object.entries(DECK).flatMap(([k, n]) => Array<string>(n).fill(k));
    return cards.splice(Math.floor(r.next() * cards.length), 1)[0]!;
  };
}
