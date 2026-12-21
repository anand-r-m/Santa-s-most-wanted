/**
 * Pure sweeping searchlight controller (R2 Big City Rooftops).
 * Rotates along a fixed sinusoidal sweep pattern from level JSON and reuses DetectionSystem watchers.
 */
import type { SearchlightDef } from '../world/levelLoader';
import { makeWatcher, type Watcher } from '../world/detection';

export interface SearchlightState {
  def: SearchlightDef;
  watcher: Watcher;
  facing: number;
  elapsed: number;
  lastSpotAt: number;
  wasSpotted: boolean;
}

/** Compute the searchlight yaw (radians) at time `elapsed`. */
export function searchlightAngleRad(def: SearchlightDef, elapsed: number): number {
  const deg = def.baseDeg + Math.sin(elapsed * Math.PI * 2 * def.speedHz + def.phase) * def.sweepDeg;
  return (deg * Math.PI) / 180;
}

export function createSearchlight(def: SearchlightDef): SearchlightState {
  const facing = searchlightAngleRad(def, 0);
  const watcher = makeWatcher(
    {
      vision: { range: def.range, angleDeg: def.angleDeg, nearRadius: 0 },
      awareness: {
        buildPerSecond: 2.8,
        decayPerSecond: 0.9,
        edgeFactor: 0.65,
        farFactor: 0.6,
        nearFactor: 0,
        releaseAt: 0.15,
        noiseBump: 0,
      },
      hearing: { radius: 0 },
    },
    { x: def.tile[0] + 0.5, z: def.tile[1] + 0.5, facing },
  );
  return {
    def,
    watcher,
    facing,
    elapsed: 0,
    lastSpotAt: -Infinity,
    wasSpotted: false,
  };
}

/**
 * Advance the searchlight sweep (unless `frozen`).
 * Returns true on the edge when Santa becomes spotted (respecting `cooldownSeconds`).
 */
export function stepSearchlight(
  s: SearchlightState,
  dt: number,
  clock: number,
  frozen: boolean,
  cooldownSeconds: number,
): boolean {
  if (!frozen) {
    s.elapsed += dt;
    s.facing = searchlightAngleRad(s.def, s.elapsed);
  }
  s.watcher.pose.facing = s.facing;
  const spotted = s.watcher.perception.sees && s.watcher.perception.spotted;
  const edge = spotted && !s.wasSpotted && clock - s.lastSpotAt >= cooldownSeconds;
  s.wasSpotted = spotted;
  if (edge) {
    s.lastSpotAt = clock;
    return true;
  }
  return false;
}
