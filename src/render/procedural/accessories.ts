import type { FactoryMap } from '../../core/assets/registry';
import { SANTA_ACC } from './acc_santa';
import { CAST_ACC } from './acc_cast';
import { guardCap, guardBaton } from './b_rooftop';
import { PAL, ball, glow, group, pColor, pNum } from './kit';

/** Small emissive bulb (lamp posts, lanterns from packs whose atlas can't glow). Params: color, size. */
const glowBulb: FactoryMap[string] = (p) =>
  group('glow_bulb', ball(0.09 * pNum(p, 'size', 1), glow(pColor(p, 'color', PAL.amber), 2), 0, 0, 0, 1));

/** Character accessories (hats, beards, held props) + small helpers. Main session owns this file. */
export const ACCESSORIES: FactoryMap = { ...SANTA_ACC, ...CAST_ACC, acc_guard_cap: guardCap, acc_baton: guardBaton, glow_bulb: glowBulb };
