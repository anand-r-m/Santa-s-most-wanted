/**
 * Shouter brain (camera-trap dad): a civilian. Never catches anyone. Spotting Santa → he stops, points and shouts
 * ("chase" state, so the "!" and red cone show; the owner adds Wanted and calls the nearest agent), then searches
 * where he last saw Santa and goes home.
 */
import type { Perception } from '../../world/detection';
import { EnemyBrain, type BrainInput } from './brain';

export class ShouterBrain extends EnemyBrain {
  protected onSpot(_p: Perception): void {
    this.enter('chase');
    this.emit('spotted');
  }

  protected updateEngaged(inp: BrainInput): void {
    this.track(inp);
    this.goal = null;
    this.pace = 'stop';
    this.look = { x: this.lastKnown.x, z: this.lastKnown.z };
    if (this.lost < this.o.timing.loseSightSeconds) return;
    this.emit('lost');
    this.startSearch(this.lastKnown);
  }
}
