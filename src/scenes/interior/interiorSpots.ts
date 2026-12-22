import type { GameContext } from '../Scene';
import type { RoomPlan } from '../../world/roomPlan';
import type { Player } from '../../entities/player';
import type { InteriorFlow } from '../../systems/interiorFlow';
import { INTERIOR } from '../../systems/interiorData';
import type { WorldPops } from '../../ui/worldTags';
import type { BuiltInterior } from './interiorBuilder';
import type { InteriorStealth } from './interiorStealth';
import type { InteriorProps } from './interiorProps';
import type { InteriorModals } from './interiorModals';
import type { SantaPose } from './santaPose';

type Spot = 'gift' | 'cookies' | 'exit' | 'letter';

export interface SpotsSetup {
  ctx: GameContext;
  plan: RoomPlan;
  built: BuiltInterior;
  flow: InteriorFlow;
  stealth: InteriorStealth;
  player: Player;
  props: InteriorProps;
  modals: InteriorModals;
  pops: WorldPops;
  pose: SantaPose;
  spawn: { x: number; z: number };
  houseId: string;
  letterId: string;
}

/** The usable things in a house (letter, tree, fireplace, cookies): which one is in reach, its prompt, and what E does. */
export class InteriorSpots {
  hp = { hp: 5, max: 5 };
  private spot: Spot | null = null;
  private cookiesEaten = false;

  constructor(private s: SpotsSetup) {}

  update(controlled: boolean): void {
    this.set(controlled ? this.nearest() : null);
  }

  clear(): void {
    this.set(null);
  }

  /** The closest usable thing in range, if Santa can use it now. */
  private nearest(): Spot | null {
    const { flow, plan, built, spawn, player } = this.s;
    const { x, z } = player, r = INTERIOR.interact.range;
    const d = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z);
    const cands: [Spot, number][] = [];
    if (flow.canReadLetter) cands.push(['letter', d(plan.letter)]);
    if (flow.canPlaceGift) cands.push(['gift', d(built.drop)]);
    if (flow.exitActive) cands.push(['exit', d(spawn)]);
    const c = plan.cookies;
    if (c && !this.cookiesEaten) cands.push(['cookies', d(c)]);
    const ok = cands.filter(([, dist]) => dist <= r).sort((a, b) => a[1] - b[1]);
    return ok[0]?.[0] ?? null;
  }

  private set(s: Spot | null): void {
    if (s === this.spot) return;
    this.spot = s;
    this.s.ctx.bus.emit('interact:prompt', s ? (s === 'cookies' && this.s.plan.template.plumCake ? { label: 'Plum cake', key: 'E' } : { ...INTERIOR.text.prompts[s] }) : null);
  }

  interact(): void {
    const { ctx, flow, stealth, plan, props, modals, pops, pose, houseId, letterId } = this.s;
    if (!flow.controllable || stealth.locked || !this.spot) return;
    const bus = ctx.bus;
    if (this.spot === 'letter' && flow.readLetter()) {
      props.letterRead();
      modals.openLetter();
      bus.emit('interior:letterRead', { houseId, letterId });
    } else if (this.spot === 'gift' && flow.canPlaceGift) {
      modals.openPicker();
    } else if (this.spot === 'cookies') {
      this.cookiesEaten = true;
      const c = plan.cookies!;
      bus.emit('player:healed', { amount: ctx.progress.mods.getInt('heal.cookies', INTERIOR.cookies.heal), source: 'milk_cookies' });
      props.eatCookies();
      const T = INTERIOR.text, full = this.hp.hp >= this.hp.max;
      const joke = plan.template.plumCake ? 'Ammamma’s plum cake! Respect.' : T.cookiePops[Math.floor(Math.random() * T.cookiePops.length)]!;
      pops.show(`${joke} ${full ? '' : `(${T.cookieHeal})`}`.trim(), c.x, c.y + 0.5, c.z);
    } else if (this.spot === 'exit' && flow.climb()) {
      pose.startClimb();
    }
    this.set(null);
  }
}
