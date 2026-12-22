/** Small pure rules around duels: who starts one, and the one-duel-at-a-time lock. */

export interface CatchInfo {
  duel?: string;
  state: string;
  stunned: boolean;
  wrapped: boolean;
}

/**
 * What an enemy touching Santa outside does: a duel (G.A.S.T. agents and guards) or nothing. Never an arrest: outside,
 * only a lost duel or the dawn ends the night. `null` = nothing (a civilian, not chasing, stunned, wrapped, Santa dashing / invisible / out of reach, or a duel running).
 */
export function catchAction(e: CatchInfo, o: { dist: number; radius: number; santaInvulnerable: boolean; santaHidden: boolean; duelRunning: boolean }): 'duel' | null {
  if (e.state !== 'chase' || e.stunned || e.wrapped || o.santaInvulnerable || o.santaHidden || o.duelRunning) return null;
  if (o.dist > o.radius) return null;
  return e.duel ? 'duel' : null;
}

/** Only one duel at a time. */
export class DuelLock {
  private holder: string | null = null;

  get active(): boolean {
    return this.holder !== null;
  }
  get by(): string | null {
    return this.holder;
  }
  begin(enemyId: string): boolean {
    if (this.holder) return false;
    this.holder = enemyId;
    return true;
  }
  end(): void {
    this.holder = null;
  }
}
