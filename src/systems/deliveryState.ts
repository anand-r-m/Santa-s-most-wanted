export type HouseStatus = 'pending' | 'delivering' | 'delivered';

export interface TargetHouse {
  id: string;
  /** Footprint in tiles: [x0, z0, x1, z1) */
  x0: number; z0: number; x1: number; z1: number;
}

/** Per-house delivery status. Pure: pending → delivering → delivered (and delivering → pending on cancel). */
export class DeliveryState {
  private status = new Map<string, HouseStatus>();

  constructor(readonly targets: TargetHouse[]) {
    for (const t of targets) this.status.set(t.id, 'pending');
  }

  get total(): number {
    return this.targets.length;
  }

  get(id: string): HouseStatus | undefined {
    return this.status.get(id);
  }

  get delivered(): number {
    let n = 0;
    for (const s of this.status.values()) if (s === 'delivered') n++;
    return n;
  }

  get remaining(): number {
    return this.total - this.delivered;
  }

  get busy(): boolean {
    for (const s of this.status.values()) if (s === 'delivering') return true;
    return false;
  }

  get allDelivered(): boolean {
    return this.total > 0 && this.delivered === this.total;
  }

  /** pending → delivering. False if the house isn't a pending target or another delivery is running. */
  start(id: string): boolean {
    if (this.status.get(id) !== 'pending' || this.busy) return false;
    this.status.set(id, 'delivering');
    return true;
  }

  /** delivering → delivered. False if it wasn't being delivered. */
  complete(id: string): boolean {
    if (this.status.get(id) !== 'delivering') return false;
    this.status.set(id, 'delivered');
    return true;
  }

  cancel(id: string): void {
    if (this.status.get(id) === 'delivering') this.status.set(id, 'pending');
  }
}

/** Nearest pending target whose footprint is within `range` tiles of (px, pz), or null. */
export function nearestInteractable(state: DeliveryState, px: number, pz: number, range: number): TargetHouse | null {
  let best: TargetHouse | null = null;
  let bestD = range;
  for (const t of state.targets) {
    if (state.get(t.id) !== 'pending') continue;
    const dx = Math.max(t.x0 - px, 0, px - t.x1);
    const dz = Math.max(t.z0 - pz, 0, pz - t.z1);
    const d = Math.hypot(dx, dz);
    if (d <= bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}
