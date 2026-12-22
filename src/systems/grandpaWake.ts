/**
 * Grandfather asleep in the easy chair (R3 Kerala interior): a second wake meter.
 * Light sleeper: smaller hearing radius than the kid, but fills faster on heard noise.
 * When woken he triggers a grandpa dialogue instead of the alarm. Pure logic.
 */
import { WakeMeter } from './wakeMeter';
import type { WakeConfig } from './interiorConfig';
import { REGION_TEXT } from './regionText';

export const GRANDPA_WAKE_CFG: WakeConfig = {
  hearing: 1.2,
  amounts: {
    walk: 0.04,
    run: 0.16,
    dash: 0.34,
    toy: 0.58,
  },
  farFactor: 0.55,
  decayPerSecond: 0.035,
  decayDelaySeconds: 2.5,
  stirringAt: 0.3,
  markHeight: 1.65,
};

export function createGrandpaWake(x: number, z: number, cfg: WakeConfig = GRANDPA_WAKE_CFG): WakeMeter {
  return new WakeMeter(cfg, x, z);
}

export function grandpaTalkWake(outcome: string): { resetTo: number; wanted: number; pop: string } {
  if (outcome === 'success') return { resetTo: 0.25, wanted: 0, pop: REGION_TEXT.kerala.grandpa.success };
  if (outcome === 'okay') return { resetTo: 0.55, wanted: 0, pop: REGION_TEXT.kerala.grandpa.okay };
  return { resetTo: 0.65, wanted: 2, pop: REGION_TEXT.kerala.grandpa.fail };
}
