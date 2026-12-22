/** Seeded decisions (mulberry32), the last-actions ring and the coverage counters of one chaos run. */
export interface Rand {
  next(): number;
  chance(p: number): boolean;
  range(a: number, b: number): number;
  pick<T>(list: readonly T[]): T;
  weighted<T>(list: readonly (readonly [T, number])[]): T;
}

export function rand(seed: number): Rand {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    chance: (p) => next() < p,
    range: (a, b) => a + next() * (b - a),
    pick: (list) => list[Math.floor(next() * list.length)]!,
    weighted: (list) => {
      let r = next() * list.reduce((n, [, w]) => n + w, 0);
      for (const [v, w] of list) if ((r -= w) <= 0) return v;
      return list[list.length - 1]![0];
    },
  };
}

export class Journal {
  readonly actions: string[] = [];
  readonly coverage: Record<string, number> = {};
  goal = 'boot';
  private t0 = performance.now();

  note(what: string): void {
    this.actions.push(`+${((performance.now() - this.t0) / 1000).toFixed(1)}s [${this.goal}] ${what}`);
    if (this.actions.length > 60) this.actions.shift();
  }

  hit(key: string, n = 1): void {
    this.coverage[key] = (this.coverage[key] ?? 0) + n;
  }
}
