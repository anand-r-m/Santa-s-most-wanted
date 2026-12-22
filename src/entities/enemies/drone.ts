/**
 * Surveillance Drone brain. Flies a patrol path with a roof-surface spotlight cone.
 * Never chases: when it spots Santa it emits 'spotted' (Wanted +1, siren chirp, calls nearest agent)
 * and hovers while tracking Santa as long as he stays in its light.
 */
import type { Perception } from '../../world/detection';
import { EnemyBrain, type BrainInput } from './brain';

export class DroneBrain extends EnemyBrain {
  /** True while hovering over and tracking a spotted Santa. */
  tracking = false;

  protected onSpot(p: Perception): void {
    this.enter('film');
    this.tracking = true;
    this.lastKnown.x = p.tx;
    this.lastKnown.z = p.tz;
    this.emit('spotted');
  }

  protected updateEngaged(inp: BrainInput): void {
    const p = inp.p;
    this.track(inp);
    this.goal = null;
    this.pace = 'stop';
    if (p.sees) {
      this.tracking = true;
      this.look = { x: p.tx, z: p.tz };
    } else {
      this.tracking = false;
      this.look = { x: this.lastKnown.x, z: this.lastKnown.z };
    }
    if (this.lost >= this.o.timing.loseSightSeconds) {
      this.tracking = false;
      this.emit('lost');
      this.enter('return');
    }
  }
}

export interface CallableAgent {
  id: string;
  active: boolean;
  kind: string;
  x: number;
  z: number;
}

/** Pick the nearest active chaser (never another drone, streamer, or trap) to alert. */
export function findNearestAgent<T extends CallableAgent>(agents: readonly T[], x: number, z: number, canReach: (a: T) => boolean = () => true): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const a of agents) {
    // An agent on another roof can never walk to the spot (BUGS.md B10).
    if (!a.active || a.kind !== 'chaser' || !canReach(a)) continue;
    const d = Math.hypot(a.x - x, a.z - z);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}
