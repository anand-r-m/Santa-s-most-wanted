/** Pure state machine for Region 4's 5 captured elves + workshop yard gate. */
import type { ElfRescueDef, Level } from '../world/levelLoader';

/** The yard gate fills the 2-tile gap left of (and at) `bossGate.tile`. */
export function gateTiles(level: Level): [number, number][] {
  if (!level.bossGate) return [];
  const [gx, gz] = level.bossGate.tile;
  return [[gx - 1, gz], [gx, gz]];
}

/** Closed: the gate gap is solid (Santa and enemies can't enter the yard). Open: walkable again. */
export function setGateClosed(level: Level, closed: boolean): void {
  for (const [x, z] of gateTiles(level)) level.grid.setSolid(x, z, closed);
}

export class ElfRescueSystem {
  readonly rescued = new Set<string>();
  readonly unlocked = new Set<string>();
  untieId: string | null = null;
  untieLeft = 0;

  constructor(readonly elves: readonly ElfRescueDef[], readonly untieSeconds = 0.9) {
    for (const e of elves) {
      if (e.lock === 'none') this.unlocked.add(e.id);
    }
  }

  get count(): number {
    return this.rescued.size;
  }

  get total(): number {
    return this.elves.length;
  }

  get gateOpen(): boolean {
    return this.elves.length > 0 && this.rescued.size >= this.elves.length;
  }

  get busy(): boolean {
    return this.untieId !== null;
  }

  isRescued(id: string): boolean {
    return this.rescued.has(id);
  }

  isLocked(id: string): boolean {
    return !this.unlocked.has(id);
  }

  unlock(id: string): void {
    this.unlocked.add(id);
  }

  nearestPending(x: number, z: number, range = 1.8): ElfRescueDef | null {
    let best: ElfRescueDef | null = null;
    let bestD2 = range * range;
    for (const e of this.elves) {
      if (this.rescued.has(e.id)) continue;
      const dx = e.tile[0] + 0.5 - x;
      const dz = e.tile[1] + 0.5 - z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  startUntie(id: string): boolean {
    if (this.untieId !== null || this.rescued.has(id) || this.isLocked(id)) return false;
    this.untieId = id;
    this.untieLeft = this.untieSeconds;
    return true;
  }

  /** Advance untie timer. Returns the rescued elf when untying finishes. */
  update(dt: number): { elf: ElfRescueDef; gateOpened: boolean } | null {
    if (this.untieId === null) return null;
    this.untieLeft -= dt;
    if (this.untieLeft > 0) return null;
    const id = this.untieId;
    this.untieId = null;
    this.untieLeft = 0;
    this.rescued.add(id);
    const elf = this.elves.find((e) => e.id === id)!;
    return { elf, gateOpened: this.gateOpen };
  }
}
