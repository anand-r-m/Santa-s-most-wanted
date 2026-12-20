/**
 * Zoom that shows a whole w × h tile room (plus its tallest wall) in an isometric orthographic view.
 * Pure maths: the room's corners are projected with the camera's yaw/pitch and compared with the view size.
 */
export interface FitInput {
  w: number;
  h: number;
  wallHeight: number;
  pitchDeg: number;
  yawDeg: number;
  /** World height shown at zoom 1 (CameraConfig.viewHeight / viewHeightMobile). */
  viewHeight: number;
  aspect: number;
  /** Extra border, ≥ 1. */
  margin: number;
}

/** Screen-space (right, up) extent of the room's bounding box in metres. */
export function roomScreenSize(i: Pick<FitInput, 'w' | 'h' | 'wallHeight' | 'pitchDeg' | 'yawDeg'>): { width: number; height: number } {
  const yaw = (i.yawDeg * Math.PI) / 180, pitch = (i.pitchDeg * Math.PI) / 180;
  // Camera right = (cos yaw, 0, -sin yaw); screen up on the ground = forward · sin(pitch), plus height · cos(pitch).
  const right = (x: number, z: number) => x * Math.cos(yaw) - z * Math.sin(yaw);
  const up = (x: number, z: number, y: number) => (-x * Math.sin(yaw) - z * Math.cos(yaw)) * Math.sin(pitch) + y * Math.cos(pitch);
  const xs: number[] = [], ys: number[] = [];
  for (const [x, z] of [[0, 0], [i.w, 0], [0, i.h], [i.w, i.h]] as const) {
    xs.push(right(x, z));
    for (const y of [0, i.wallHeight]) ys.push(up(x, z, y));
  }
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

/** The zoom (≥ minZoom, ≤ maxZoom) at which the whole room fits; below minZoom it stops. */
export function fitZoom(i: FitInput, maxZoom: number, minZoom = 0.3): number {
  const s = roomScreenSize(i);
  const needH = s.height * i.margin, needW = (s.width * i.margin) / i.aspect;
  const need = Math.max(needH, needW);
  return Math.min(maxZoom, Math.max(minZoom, i.viewHeight / need));
}
