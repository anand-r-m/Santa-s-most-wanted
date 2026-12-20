/** Camera focus goal: player + look-ahead, clamped to level bounds (with a margin so the map edge isn't hugged). */
export function clampAxis(v: number, size: number, margin: number): number {
  const lo = margin;
  const hi = size - margin;
  return lo >= hi ? size / 2 : Math.min(hi, Math.max(lo, v));
}
