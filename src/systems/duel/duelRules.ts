/** Small pure rules around duels: who starts one, and the one-duel-at-a-time lock. */

export interface CatchInfo {
  arrests: boolean;
  duel?: string;
  state: string;
  stunned: boolean;
  wrapped: boolean;
}

/**
 * What an enemy touching Santa does. `duel` for tax / elite agents, `arrest` for parents and the camera dad, `null`
 * when nothing happens (not chasing, stunned, wrapped, Santa dashing / invisible / out of reach, or a duel running).
 */
export function catchAction(e: CatchInfo, o: { dist: number; radius: number; santaInvulnerable: boolean; santaHidden: boolean; duelRunning: boolean }): 'duel' | 'arrest' | null {
  if (e.state !== 'chase' || e.stunned || e.wrapped || o.santaInvulnerable || o.santaHidden || o.duelRunning) return null;
  if (o.dist > o.radius) return null;
  if (e.duel) return 'duel';
  return e.arrests ? 'arrest' : null;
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
