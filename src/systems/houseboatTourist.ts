/**
 * Drifting Kerala houseboat with a tourist on deck filming the lights.
 * Moving vision cone with YouTuber-kid behaviour: Wanted +1 on spot, no chase. Pure logic.
 */
import { tuneWatcher } from './difficulty';
import { Modifiers } from './modifiers';
import { makeWatcher, type Watcher, type WatcherConfig } from '../world/detection';

export interface HouseboatDef {
  id: string;
  route: [number, number][];
  speed: number;
  range: number;
  angleDeg: number;
  /** Offset angle (degrees) relative to boat heading for the tourist's camera cone. */
  coneOffsetDeg: number;
  wanted: number;
}

export interface HouseboatState {
  readonly def: HouseboatDef;
  readonly watcher: Watcher;
  x: number;
  z: number;
  heading: number;
  segment: number;
  cooldown: number;
}

function touristWatcherCfg(def: HouseboatDef): WatcherConfig {
  return {
    vision: { range: def.range, angleDeg: def.angleDeg, nearRadius: 0 },
    awareness: {
      buildPerSecond: 2.0,
      decayPerSecond: 0.7,
      edgeFactor: 0.6,
      farFactor: 0.55,
      nearFactor: 0,
      releaseAt: 0.25,
      noiseBump: 0,
    },
    hearing: { radius: 0 },
  };
}

export function createHouseboat(raw: HouseboatDef, mods = new Modifiers()): HouseboatState {
  const tuned = tuneWatcher(touristWatcherCfg(raw), mods);
  const def = { ...raw, range: tuned.vision.range, angleDeg: tuned.vision.angleDeg };
  const start = def.route[0] ?? [0, 0];
  const x = start[0] + 0.5;
  const z = start[1] + 0.5;
  const watcher = makeWatcher(tuned, { x, z, facing: 0 });
  return { def, watcher, x, z, heading: 0, segment: 0, cooldown: 0 };
}

/** Advance boat drift along its canal route. Returns true on a new spotting edge (Wanted +1). */
export function stepHouseboat(state: HouseboatState, dt: number, spotCooldown = 8): boolean {
  const route = state.def.route;
  if (route.length >= 2) {
    const nextIdx = (state.segment + 1) % route.length;
    const target = route[nextIdx]!;
    const tx = target[0] + 0.5;
    const tz = target[1] + 0.5;
    const dx = tx - state.x;
    const dz = tz - state.z;
    const dist = Math.hypot(dx, dz);
    const step = state.def.speed * dt;
    if (dist <= step || dist < 1e-4) {
      state.x = tx;
      state.z = tz;
      state.segment = nextIdx;
    } else {
      state.x += (dx / dist) * step;
      state.z += (dz / dist) * step;
      state.heading = Math.atan2(dx, dz);
    }
  }
  state.watcher.pose.x = state.x;
  state.watcher.pose.z = state.z;
  state.watcher.pose.facing = state.heading + (state.def.coneOffsetDeg * Math.PI) / 180;
  state.cooldown = Math.max(0, state.cooldown - dt);
  if (state.watcher.perception.sees && state.watcher.perception.spotted && state.cooldown <= 0) {
    state.cooldown = spotCooldown;
    return true;
  }
  return false;
}
