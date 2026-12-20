import type { FactoryMap } from '../../core/assets/registry';
import { PROPS_A } from './propsA';
import { PROPS_B } from './propsB';
import { ACCESSORIES } from './accessories';

/** Procedural factory registry. Ids here are referenced from assets.json "factory" / "attach". */
export const FACTORIES: FactoryMap = { ...PROPS_A, ...PROPS_B, ...ACCESSORIES };
