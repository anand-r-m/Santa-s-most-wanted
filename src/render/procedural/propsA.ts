import type { FactoryMap } from '../../core/assets/registry';
import { keralaStarLantern, lampPostKerala } from './a_lantern';
import { coconutPalm, snowPile, snowCap, canalWater } from './a_nature';
import { houseboat } from './a_houseboat';
import { churchFacade } from './a_church';
import { chimney } from './a_chimney';
import { gift, milkCookies, noisyToy } from './a_small';
import { fireplace } from './a_fireplace';
import { PROPS_VILLAGE } from './a_village';

/** Group A procedural props. See kit.ts for the contract. */
export const PROPS_A: FactoryMap = {
  keralaStarLantern, coconutPalm, houseboat, churchFacade, chimney, fireplace, gift, milkCookies, noisyToy,
  snowPile, snowCap, canalWater, lampPostKerala, ...PROPS_VILLAGE,
};
