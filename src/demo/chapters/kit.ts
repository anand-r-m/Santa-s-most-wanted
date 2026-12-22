/** Small staging helpers shared by the chapters. */
import type { Enemy } from '../../entities/enemies/enemy';
import type { Stage } from '../stage';

/** Send every other enemy to a corner, asleep, so a shot shows only its own cast. */
export function park(s: Stage, keep: readonly Enemy[] = []): void {
  for (const e of s.d.exterior!.stealth.enemies) {
    if (keep.includes(e)) continue;
    if (e.active) e.brain.standDown();
    e.stunLeft = 1e6;
    e.mover.x = e.mover.z = 1.5;
    e.watcher.awareness.reset();
  }
}

/** A fresh enemy on its mark. Yaw 0 looks down +z (left-down on screen), PI / 2 down +x (right-down). */
export function cast(s: Stage, type: string, x: number, z: number, yaw = 0): Enemy {
  const e = s.d.exterior!.stealth.spawn(type, x, z, `demo-${type}-${Math.round(x)}-${Math.round(z)}`);
  e.facing = yaw;
  (e.brain as unknown as { idleYaw: number }).idleYaw = yaw;
  return e;
}

export function place(s: Stage, x: number, z: number): void {
  s.d.setup.placeSanta(x, z);
}
