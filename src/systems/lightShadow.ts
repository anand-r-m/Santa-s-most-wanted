/**
 * Data-driven Light & Shadow stealth mechanic (enabled in R3 Kerala).
 * Standing inside a star-lantern / lamp light pool speeds up watcher awareness (1.5×);
 * staying in deep shadow slows it down (0.6×). Pure logic, no Three.js.
 */

export interface LightPool {
  x: number;
  z: number;
  radius: number;
  color: string;
}

export interface LightShadowConfig {
  enabled: boolean;
  /** Watcher awareness build multiplier inside a light pool. */
  litMultiplier: number;
  /** Watcher awareness build multiplier outside all light pools (shadow). */
  shadowMultiplier: number;
  pools: LightPool[];
}

export const NO_LIGHT_SHADOW: LightShadowConfig = {
  enabled: false,
  litMultiplier: 1,
  shadowMultiplier: 1,
  pools: [],
};

export function inLightPool(pools: readonly LightPool[], x: number, z: number): boolean {
  for (const p of pools) {
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz <= p.radius * p.radius) return true;
  }
  return false;
}

export function awarenessLightMultiplier(cfg: LightShadowConfig, x: number, z: number): number {
  if (!cfg.enabled) return 1;
  return inLightPool(cfg.pools, x, z) ? cfg.litMultiplier : cfg.shadowMultiplier;
}
