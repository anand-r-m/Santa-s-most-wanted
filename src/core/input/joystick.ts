/** Thumb offset from the joystick origin (screen px, y down) → move vector (y up), length ≤ 1, with dead zone. */
export function joystickVector(dx: number, dy: number, maxRadius: number, deadzone: number): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: 0, y: 0 };
  const mag = Math.min(1, len / maxRadius);
  if (mag < deadzone) return { x: 0, y: 0 };
  const scaled = (mag - deadzone) / (1 - deadzone);
  return { x: (dx / len) * scaled, y: (-dy / len) * scaled };
}

/** Convert a screen-space stick vector (x right, y up) to a world-space direction using the camera's ground basis. */
export function screenToWorld(
  ax: number, ay: number,
  right: { x: number; z: number }, forward: { x: number; z: number },
): { x: number; z: number } {
  return { x: right.x * ax + forward.x * ay, z: right.z * ax + forward.z * ay };
}
