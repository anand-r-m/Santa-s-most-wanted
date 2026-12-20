import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PROPS_A } from './propsA';

const VARIANTS: Record<string, Record<string, unknown>[]> = {
  keralaStarLantern: [{ color: 'gold' }, { color: 'magenta' }, { color: 'lanternCyan' }],
  coconutPalm: [{ height: 4 }, { height: 6, lean: 15 }],
  churchFacade: [{ lit: true }, { lit: false }],
  chimney: ['brick', 'clay', 'vent', 'hq'].flatMap((variant) => [{ variant }, { variant, locked: true }]),
  gift: ['classic', 'holly', 'snowflake', 'golden', 'star'].map((variant) => ({ variant })),
  milkCookies: [{ kerala: true }],
  noisyToy: ['train', 'duck', 'blocks'].map((variant) => ({ variant })),
  snowPile: [{ size: 2 }],
  snowCap: [{ w: 5, d: 3 }],
  canalWater: [{ w: 4, d: 6 }],
};
const HANGING = new Set(['keralaStarLantern']);
const LOW = new Set(['houseboat']);

describe('PROPS_A', () => {
  for (const [id, fac] of Object.entries(PROPS_A)) {
    const cases: Record<string, unknown>[] = [{}, { bogus: 'x', size: 'y', variant: 5 }, ...(VARIANTS[id] ?? [])];
    cases.forEach((params, i) => {
      it(`${id} #${i} ${JSON.stringify(params)}`, () => {
        const o = fac(params);
        expect(o).toBeInstanceOf(THREE.Object3D);
        let meshes = 0;
        o.traverse((c) => { if ((c as THREE.Mesh).isMesh) meshes++; });
        expect(meshes).toBeGreaterThan(0);
        const b = new THREE.Box3().setFromObject(o);
        expect(b.isEmpty()).toBe(false);
        for (const v of [b.min, b.max]) { expect(Number.isFinite(v.x + v.y + v.z)).toBe(true); }
        if (!HANGING.has(id)) expect(b.min.y).toBeGreaterThan(LOW.has(id) ? -0.6 : -0.6);
        if (!HANGING.has(id) && !LOW.has(id)) expect(b.min.y).toBeLessThan(0.05);
        expect(() => (o.userData.update as ((dt: number, t: number) => void) | undefined)?.(0.016, 1)).not.toThrow();
      });
    });
  }
  it('userData contracts', () => {
    expect(PROPS_A.keralaStarLantern!({}).userData.hangHeight).toBeGreaterThan(0.5);
    expect(PROPS_A.houseboat!({}).userData.deck).toBeDefined();
    const c = PROPS_A.chimney!({ locked: true });
    expect(c.getObjectByName('lock')).toBeDefined();
    expect(c.userData.mouth).toBeDefined();
  });
});
