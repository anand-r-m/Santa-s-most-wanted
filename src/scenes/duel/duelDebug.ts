import type { DebugOverlay } from '../../debug/overlay';
import type { PlayerHealth } from '../../systems/combat/health';
import type { DuelSim } from '../../systems/duel/duelSim';

/** ?debug=1 inside a duel: enemy HP → 1, god mode, refill cooldowns, a live readout of the enemy's state. */
export function mountDuelDebug(d: DebugOverlay, sim: DuelSim, health: PlayerHealth): () => void {
  const offs = [
    d.info('duel', () => `${sim.ai.def.name} hp ${sim.enemy.hp}/${sim.enemy.maxHp}${sim.isBoss ? ` · P${sim.bossPhase}` : ''} · ${sim.ai.state}${sim.ai.move ? ` (${sim.ai.move.name}${sim.ai.move.windup ? ` ${sim.ai.move.windup.toFixed(2)}s` : ''})` : ''} · blind ${sim.blindLeft.toFixed(1)} · net ${sim.netLeft.toFixed(1)} · ${sim.elapsed.toFixed(0)} s · cookies ${health.hp}/${health.max}${health.god ? ' · GOD' : ''}`),
    d.button('enemy HP → 1', () => (sim.enemy.hp = 1)),
    d.button('god mode', () => (health.god = !health.god)),
    d.button('refill cooldowns', () => sim.cooldowns.refill()),
    d.button('skip → escape ready', () => (sim.elapsed = Math.max(sim.elapsed, 8))),
    ...(sim.isBoss ? [
      d.button('boss P1', () => sim.setBossPhase(1)),
      d.button('boss P2', () => sim.setBossPhase(2)),
      d.button('boss P3', () => sim.setBossPhase(3)),
    ] : []),
  ];
  return () => offs.forEach((o) => o());
}
