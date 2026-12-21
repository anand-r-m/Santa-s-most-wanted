/** Pure Krampus boss rules: 3 phases, move pools, minimum reaction time, pillar-stun, and bark lines. */
export interface BossMove {
  id: string;
  windup: number;
}

export type BossPhase = 1 | 2 | 3;

export const MIN_BOSS_REACTION_SECONDS = 0.6;
export const PILLAR_STUN_SECONDS = 2.0;
export const BOSS_HOHOHO_STUN_SECONDS = 1.2;

export const PHASE_MOVES: Record<BossPhase, readonly string[]> = {
  1: ['chain_lash', 'hoof_stomp', 'bounty_charge'],
  2: ['chain_lash', 'hoof_stomp', 'bounty_charge', 'coal_rain', 'chain_hook', 'paperwork_agents'],
  3: ['chain_lash', 'hoof_stomp', 'bounty_charge', 'coal_rain', 'chain_hook', 'paperwork_agents', 'contract_termination'],
};

export const KRAMPUS_BARKS = {
  phase2: "Time for overtime! Let's see your compliance paperwork!",
  phase3: 'CONTRACT TERMINATION! Nobody delivers on MY turf!',
  hitSanta: 'Four point nine stars, baby! Read the reviews!',
  stunned: 'Ow! That candy-cane pillar was NOT up to code!',
  blinded: 'My eyes! Coal dust is an OSHA violation!',
  start: 'Licensed Bounty Contractor, reporting for repossession!',
} as const;

export function bossPhaseForHp(hp: number, maxHp: number): BossPhase {
  if (maxHp <= 0) return 1;
  const ratio = hp / maxHp;
  if (ratio > 2 / 3) return 1;
  if (ratio > 1 / 3) return 2;
  return 3;
}

export function movesForPhase<T extends BossMove>(allMoves: readonly T[], phase: BossPhase): T[] {
  const allowed = PHASE_MOVES[phase];
  return allMoves.filter((m) => allowed.includes(m.id));
}

export function effectiveWindup(move: BossMove, phase: BossPhase): number {
  const raw = phase === 3 ? move.windup * 0.85 : move.windup;
  return Math.max(MIN_BOSS_REACTION_SECONDS, raw);
}
