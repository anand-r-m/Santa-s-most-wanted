import * as THREE from 'three';
import type { DebugOverlay } from '../../debug/overlay';
import type { Player } from '../../entities/player';
import { nearestFree } from '../../world/pathfinding';
import type { CombatLoop } from './combatLoop';
import type { StealthLoop } from './stealthLoop';

/**
 * ?debug=1 combat tools: god mode, refill cooldowns / cookies, spawn a tax agent near Santa (button) or at the
 * mouse cursor (press T over the game). Returns a cleanup function.
 */
export function mountCombatDebug(d: DebugOverlay, combat: CombatLoop, stealth: StealthLoop, player: Player): () => void {
  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  let seen = false;

  const spawnAt = (x: number, z: number): void => {
    const free = nearestFree(combat.grid, Math.floor(x), Math.floor(z), 4);
    if (!free) return;
    const e = stealth.spawn('tax_agent', free[0] + 0.5, free[1] + 0.5);
    e.brain.dispatch(player.x, player.z);
  };
  const onMove = (ev: PointerEvent) => {
    ndc.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
    seen = true;
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.code !== 'KeyT' || !seen) return;
    const camera = combat.camera;
    if (!camera) return;
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(ground, hit)) spawnAt(hit.x, hit.z);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('keydown', onKey);
  const offs = [
    d.info('combat', () => {
      const h = combat.health, cd = combat.actions.cooldowns;
      return `hp ${h.hp}/${h.max}${h.god ? ' · GOD' : ''}${h.invulnerable ? ' · i-frames' : ''} · combo ${combat.melee.combo} · cd ${['snowball', 'coal_bomb', 'ho_ho_ho'].map((i) => cd.remaining(i).toFixed(1)).join('/')} · clouds ${stealth.clouds.clouds.length}`;
    }),
    d.button('god mode', () => (combat.health.god = !combat.health.god)),
    d.button('refill cooldowns', () => {
      combat.actions.cooldowns.refill();
      combat.health.refill();
      combat.bus.emit('player:health', { hp: combat.health.hp, max: combat.health.max });
    }),
    d.button('spawn agent (T = at cursor)', () => spawnAt(player.x + Math.sin(player.motion.facing) * 5, player.z + Math.cos(player.motion.facing) * 5)),
  ];
  return () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('keydown', onKey);
    for (const o of offs) o();
  };
}
