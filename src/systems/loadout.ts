/** Which 3 duel abilities are equipped. Pure helpers; the world map's Loadout panel and the save use them. */
export const LOADOUT_SIZE = 3;

/**
 * A valid loadout: exactly 3 distinct unlocked ids. Invalid entries (unknown, locked, duplicates) are dropped and the gaps
 * are filled from `fallback` (the starters), then from any other unlocked ability.
 */
export function validateLoadout(equipped: readonly string[], unlocked: readonly string[], fallback: readonly string[]): string[] {
  const ok = new Set(unlocked);
  const out: string[] = [];
  const add = (id: string | undefined) => {
    if (id && ok.has(id) && !out.includes(id) && out.length < LOADOUT_SIZE) out.push(id);
  };
  equipped.forEach(add);
  fallback.forEach(add);
  unlocked.forEach(add);
  return out;
}

/** Put `id` in `slot`. If it is already equipped elsewhere the two slots swap. Locked / unknown ids change nothing. */
export function setSlot(loadout: readonly string[], slot: number, id: string, unlocked: readonly string[]): string[] {
  if (slot < 0 || slot >= loadout.length || !unlocked.includes(id)) return [...loadout];
  const next = [...loadout];
  const from = next.indexOf(id);
  if (from >= 0) next[from] = next[slot]!;
  next[slot] = id;
  return next;
}
