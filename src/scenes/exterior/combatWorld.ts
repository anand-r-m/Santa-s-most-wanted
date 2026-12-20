import type { EventBus } from '../../core/events';
import type { Grid } from '../../world/grid';
import type { Enemy } from '../../entities/enemies/enemy';
import type { CloudField } from '../../systems/combat/clouds';
import type { Hitbox } from '../../systems/combat/projectiles';
import type { CombatVfx } from '../../render/combatVfx';

/** What the melee + abilities need from the exterior. The CombatLoop implements the callbacks. */
export interface CombatWorld {
  bus: EventBus;
  grid: Grid;
  vfx: CombatVfx;
  clouds: CloudField;
  readonly enemies: readonly Enemy[];
  /** Screen shake (already scaled by the shake settings). */
  shake(amount: number): void;
  /** A fight happened here: noise + maybe Wanted from anyone watching. */
  fight(x: number, z: number, noiseRadius: number, source: string): void;
  /** Called after a hit that defeated or hurt an enemy (hit feedback, pips, "mmph"). */
  onHit(e: Enemy, x: number, z: number, kind: string): void;
  onDefeated(e: Enemy): void;
}

/** Enemies Santa's cane / balls / bombs can damage. */
export function hittableEnemies(w: CombatWorld): Enemy[] {
  return w.enemies.filter((e) => e.hittable);
}

export function hitboxOf(e: Enemy): Hitbox {
  return { id: e.id, x: e.x, z: e.z, r: e.type.radius };
}
