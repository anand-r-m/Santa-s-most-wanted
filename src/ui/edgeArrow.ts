export interface Rect { left: number; top: number; right: number; bottom: number }
export interface EdgeMarker { x: number; y: number; angle: number }

/**
 * Where an off-screen target's arrow sits. (sx, sy) = target in viewport px, `rect` = the safe area arrows live in.
 * Returns null when the target is inside the rect (no arrow needed). `angle` = radians, 0 = pointing right, clockwise (CSS).
 */
export function edgeMarker(sx: number, sy: number, rect: Rect): EdgeMarker | null {
  if (sx >= rect.left && sx <= rect.right && sy >= rect.top && sy <= rect.bottom) return null;
  const cx = (rect.left + rect.right) / 2;
  const cy = (rect.top + rect.bottom) / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  const hw = (rect.right - rect.left) / 2;
  const hh = (rect.bottom - rect.top) / 2;
  const k = Math.min(hw / Math.max(Math.abs(dx), 1e-6), hh / Math.max(Math.abs(dy), 1e-6));
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}
