/** Builds the Enemy list for a level from its JSON spawns (traps get a hidden responder at their door). */
import type { AssetRegistry } from '../../core/assets/registry';
import type { Level } from '../../world/levelLoader';
import type { SightGrid } from '../../world/sight';
import { Enemy } from './enemy';
import type { EnemiesConfig } from './enemyConfig';

export interface TrapLink {
  trap: Enemy;
  responder: Enemy | null;
  door: [number, number];
}

const centre = (t: [number, number]) => ({ x: t[0] + 0.5, z: t[1] + 0.5 });

export function enemyType(cfg: EnemiesConfig, id: string, where: string) {
  const t = cfg.types[id];
  if (!t) throw new Error(`${where}: unknown enemy type "${id}" (enemies.json has ${Object.keys(cfg.types).join(', ')})`);
  return t;
}

/** Every model id the level's enemies (and possible reinforcements) need. */
export function enemyModels(cfg: EnemiesConfig, level: Level): string[] {
  const ids = new Set<string>();
  const add = (type: string) => {
    const t = cfg.types[type];
    if (!t) return;
    ids.add(t.model);
    if (t.responder) ids.add(cfg.types[t.responder]?.model ?? t.model);
  };
  for (const e of level.spawns.enemies) add(e.type);
  for (const r of level.wanted.table) add(r.type);
  return [...ids];
}

export function spawnLevelEnemies(cfg: EnemiesConfig, level: Level, assets: AssetRegistry, rng: () => number, sight: SightGrid = level.grid): { enemies: Enemy[]; traps: TrapLink[] } {
  const enemies: Enemy[] = [];
  const traps: TrapLink[] = [];
  const counts = new Map<string, number>();
  const nextId = (type: string) => {
    const n = (counts.get(type) ?? 0) + 1;
    counts.set(type, n);
    return `${type}#${n}`;
  };
  level.spawns.enemies.forEach((sp, i) => {
    const type = enemyType(cfg, sp.type, `${level.id} spawns.enemies[${i}]`);
    const { x, z } = centre(sp.tile);
    const e = new Enemy({ id: nextId(sp.type), type, x, z, facing: sp.facing, waypoints: sp.patrol.map(centre), rng }, level.grid, assets, cfg, sight);
    enemies.push(e);
    if (type.kind !== 'trap') return;
    const door = sp.door ?? sp.tile;
    let responder: Enemy | null = null;
    if (type.responder) {
      const rt = enemyType(cfg, type.responder, `enemies.json ${type.id}.responder`);
      const d = centre(door);
      responder = new Enemy({ id: nextId(rt.id), type: rt, x: d.x, z: d.z, facing: sp.facing, waypoints: [], rng }, level.grid, assets, cfg, sight);
      enemies.push(responder);
    }
    traps.push({ trap: e, responder, door });
  });
  return { enemies, traps };
}
