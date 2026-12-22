/** Counts what happened during one region attempt (for the dawn summary). Listens to the bus; pure otherwise. */
import type { EventBus } from '../core/events';
import type { GiftRecord } from './gifts';

export interface RegionResult {
  regionId: string;
  delivered: number;
  total: number;
  secondsLeft: number;
  dawnSeconds: number;
  /** Gifts that matched the kid's letter. */
  right: number;
  gifts: GiftRecord[];
  spotted: number;
  woken: number;
  duelsWon: number;
  /** Elves untied (Region 4). */
  elves: number;
}

export class RunStats {
  spotted = 0;
  woken = 0;
  duelsWon = 0;
  elves = 0;
  private offs: (() => void)[];

  constructor(bus: EventBus) {
    this.offs = [
      bus.on('player:spotted', () => this.spotted++),
      bus.on('interior:kidWoke', () => this.woken++),
      bus.on('elf:rescued', () => this.elves++),
      bus.on('duel:end', ({ outcome }) => {
        if (outcome === 'win') this.duelsWon++;
      }),
    ];
  }

  dispose(): void {
    for (const o of this.offs) o();
    this.offs = [];
  }
}
