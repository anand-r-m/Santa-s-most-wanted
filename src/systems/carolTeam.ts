/**
 * Kerala Carol Teams: friendly singing groups walking a set route with a drum and a Santa-costume member.
 * Near them, Santa's noise is masked (×0.2); walking inside the group hides him from agents ("Just another carol Santa").
 * They never alert anyone. Pure logic, no Three.js.
 */

export interface CarolTeamDef {
  id: string;
  route: [number, number][];
  speed: number;
  /** Distance from the team centre where noise is multiplied by noiseFactor. */
  maskRadius: number;
  /** Distance from the team centre where Santa blends in and is hidden from agents. */
  hideRadius: number;
  /** Noise multiplier when near a team (default 0.2). */
  noiseFactor: number;
  /** Seconds between drumbeat SFX hooks. */
  drumInterval: number;
}

export interface CarolTeamState {
  readonly def: CarolTeamDef;
  x: number;
  z: number;
  facing: number;
  segment: number;
  drumTimer: number;
}

export function createCarolTeam(def: CarolTeamDef): CarolTeamState {
  const start = def.route[0] ?? [0, 0];
  return {
    def,
    x: start[0] + 0.5,
    z: start[1] + 0.5,
    facing: 0,
    segment: 0,
    drumTimer: def.drumInterval,
  };
}

export function stepCarolTeam(state: CarolTeamState, dt: number, frozen = false): { drumBeat: boolean } {
  if (frozen || state.def.route.length < 2) return { drumBeat: false };
  const route = state.def.route;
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
    state.facing = Math.atan2(dx, dz);
  }
  state.drumTimer -= dt;
  let drumBeat = false;
  if (state.drumTimer <= 0) {
    state.drumTimer += state.def.drumInterval;
    drumBeat = true;
  }
  return { drumBeat };
}

export function isHiddenInCarolTeam(teams: readonly CarolTeamState[], x: number, z: number): boolean {
  for (const t of teams) {
    if (Math.hypot(x - t.x, z - t.z) <= t.def.hideRadius) return true;
  }
  return false;
}

export function carolNoiseMultiplier(teams: readonly CarolTeamState[], x: number, z: number): number {
  let mul = 1;
  for (const t of teams) {
    if (Math.hypot(x - t.x, z - t.z) <= t.def.maskRadius) {
      mul = Math.min(mul, t.def.noiseFactor);
    }
  }
  return mul;
}
