/**
 * Backwater ferry jetties: Santa interacts to board a small country boat (vallam) that glides
 * along a fixed route to the opposite jetty (~4 s). Santa stays exposed on the water during the ride
 * (watchers can still see him). Pure logic, no Three.js.
 */

export interface FerryDef {
  id: string;
  /** Jetty A tile coordinates [x, z]. */
  from: [number, number];
  /** Jetty B tile coordinates [x, z]. */
  to: [number, number];
  /** Crossing duration in seconds (~4 s). */
  duration: number;
}

export interface FerryState {
  readonly def: FerryDef;
  /** Current side when docked. */
  dockedAt: 'from' | 'to';
  /** True while gliding across the canal with Santa aboard. */
  riding: boolean;
  progress: number;
  x: number;
  z: number;
  facing: number;
}

export function createFerry(def: FerryDef): FerryState {
  const fx = def.from[0] + 0.5;
  const fz = def.from[1] + 0.5;
  const tx = def.to[0] + 0.5;
  const tz = def.to[1] + 0.5;
  return {
    def,
    dockedAt: 'from',
    riding: false,
    progress: 0,
    x: fx,
    z: fz,
    facing: Math.atan2(tx - fx, tz - fz),
  };
}

/** Position of the jetty opposite where the boat currently is, or null if mid-ride. */
export function nearFerryJetty(state: FerryState, px: number, pz: number, range = 1.9): 'from' | 'to' | null {
  if (state.riding) return null;
  const fx = state.def.from[0] + 0.5;
  const fz = state.def.from[1] + 0.5;
  const tx = state.def.to[0] + 0.5;
  const tz = state.def.to[1] + 0.5;
  if (Math.hypot(px - fx, pz - fz) <= range) return 'from';
  if (Math.hypot(px - tx, pz - tz) <= range) return 'to';
  return null;
}

/** Board the ferry from either jetty (if the boat is across, it snaps smoothly for convenience). */
export function boardFerry(state: FerryState, side: 'from' | 'to'): void {
  state.dockedAt = side;
  state.riding = true;
  state.progress = 0;
  const start = side === 'from' ? state.def.from : state.def.to;
  const end = side === 'from' ? state.def.to : state.def.from;
  state.x = start[0] + 0.5;
  state.z = start[1] + 0.5;
  state.facing = Math.atan2(end[0] - start[0], end[1] - start[1]);
}

/** Advance a ferry ride. Returns `{ arrived, exposed: true }` while Santa rides across open water. */
export function stepFerry(state: FerryState, dt: number): { arrived: boolean; exposed: boolean; x: number; z: number } {
  if (!state.riding) return { arrived: false, exposed: false, x: state.x, z: state.z };
  state.progress = Math.min(1, state.progress + dt / Math.max(0.1, state.def.duration));
  const start = state.dockedAt === 'from' ? state.def.from : state.def.to;
  const end = state.dockedAt === 'from' ? state.def.to : state.def.from;
  // Gentle ease-in-out glide across the water
  const u = state.progress * state.progress * (3 - 2 * state.progress);
  state.x = start[0] + 0.5 + (end[0] - start[0]) * u;
  state.z = start[1] + 0.5 + (end[1] - start[1]) * u;
  if (state.progress >= 1) {
    state.riding = false;
    state.dockedAt = state.dockedAt === 'from' ? 'to' : 'from';
    state.progress = 0;
    return { arrived: true, exposed: false, x: state.x, z: state.z };
  }
  return { arrived: false, exposed: true, x: state.x, z: state.z };
}
