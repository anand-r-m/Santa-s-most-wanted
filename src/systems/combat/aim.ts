/** Auto-aim: nearest valid enemy within a forward cone, else the facing direction. Keyboard and touch share it. */
import { angleDiff, yawTo } from '../../world/sight';

export interface AimTarget {
  id: string;
  x: number;
  z: number;
}

export interface AimConfig {
  range: number;
  /** Full cone angle (deg). */
  coneDeg: number;
  fallbackAhead: number;
}

export function pickTarget<T extends AimTarget>(px: number, pz: number, facing: number, targets: readonly T[], cfg: AimConfig): T | null {
  const half = (cfg.coneDeg * Math.PI) / 360;
  let best: T | null = null;
  let bestD = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - px, t.z - pz);
    if (d > cfg.range) continue;
    // Anything on top of Santa counts as "in front".
    if (d > 0.4 && Math.abs(angleDiff(yawTo(px, pz, t.x, t.z), facing)) > half) continue;
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

/** Unit direction to shoot: at the target, else along `facing`. */
export function aimDirection(px: number, pz: number, facing: number, target: AimTarget | null): { x: number; z: number } {
  if (target) {
    const d = Math.hypot(target.x - px, target.z - pz);
    if (d > 1e-3) return { x: (target.x - px) / d, z: (target.z - pz) / d };
  }
  return { x: Math.sin(facing), z: Math.cos(facing) };
}

/** Where a lobbed bomb lands: on the target, else `ahead` metres in front. */
export function aimPoint(px: number, pz: number, facing: number, target: AimTarget | null, ahead: number): { x: number; z: number } {
  if (target) return { x: target.x, z: target.z };
  return { x: px + Math.sin(facing) * ahead, z: pz + Math.cos(facing) * ahead };
}
