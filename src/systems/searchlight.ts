/**
 * Pure sweeping searchlight controller (R2 Big City Rooftops).
 * Rotates along a fixed sinusoidal sweep pattern from level JSON and reuses DetectionSystem watchers.
 */
import type { SearchlightDef } from '../world/levelLoader';
import { Modifiers } from './modifiers';
import { makeWatcher, type Watcher } from '../world/detection';

export interface SearchlightState {
  def: SearchlightDef;
  watcher: Watcher;
  facing: number;
  elapsed: number;
  /** Sweep speed multiplier 0..1: eases to a stop on freeze and back, so angular velocity never jumps. */
  rate: number;
  lastSpotAt: number;
  wasSpotted: boolean;
}

const FREEZE_EASE_PER_SECOND = 4;

/** Compute the searchlight yaw (radians) at time `elapsed`. */
export function searchlightAngleRad(def: SearchlightDef, elapsed: number): number {
  const deg = def.baseDeg + Math.sin(elapsed * Math.PI * 2 * def.speedHz + def.phase) * def.sweepDeg;
  return (deg * Math.PI) / 180;
}

/** `mods`: difficulty (range, angle, awareness speed). `def` on the state is the tuned one, so the drawn cone matches the sensing. */
export function createSearchlight(raw: SearchlightDef, mods = new Modifiers()): SearchlightState {
  const def = { ...raw, range: mods.get('vision.range', raw.range), angleDeg: mods.get('vision.angle', raw.angleDeg) };
  const facing = searchlightAngleRad(def, 0);
  const watcher = makeWatcher(
    {
      vision: { range: def.range, angleDeg: def.angleDeg, nearRadius: 0 },
      awareness: {
        buildPerSecond: mods.get('awareness.build', 2.8),
        decayPerSecond: mods.get('awareness.decay', 0.9),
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
    rate: 1,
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
  s.rate = Math.min(1, Math.max(0, s.rate + (frozen ? -dt : dt) * FREEZE_EASE_PER_SECOND));
  s.elapsed += dt * s.rate;
  s.facing = searchlightAngleRad(s.def, s.elapsed);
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
