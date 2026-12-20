import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PROPS_B } from './propsB';

const variants: Record<string, Record<string, unknown>[]> = {
  gastSign: [{}, { kind: 'wall' }, { kind: 'post', text: 'NO SANTAS' }],
  wantedPoster: [{}, { kind: 'post' }],
  neonSign: [{}, { color: 'neonViolet' }, { color: 'sodium', text: 'X' }],
  surveillanceDrone: [{}, { hover: 3, coneRadius: 2 }],
  searchlight: [{}, { range: 14 }],
};
const named: Record<string, string[]> = {
  surveillanceDrone: ['cone', 'ring'], gastBarrier: ['beacon'], searchlight: ['head', 'beam', 'spot'],
  krampus: ['body', 'head', 'armL', 'armR', 'tongue'], scannerGate: ['sensor'], candyCaneTower: ['camera'],
};

describe('PROPS_B', () => {
  for (const id of Object.keys(PROPS_B)) {
    for (const params of variants[id] ?? [{}]) {
      it(`${id} ${JSON.stringify(params)}`, () => {
        const o = PROPS_B[id]!(params);
        expect(o).toBeInstanceOf(THREE.Object3D);
        let meshes = 0;
        o.traverse((c) => { if ((c as THREE.Mesh).isMesh) meshes++; });
        expect(meshes).toBeGreaterThanOrEqual(1);
        const b = new THREE.Box3().setFromObject(o);
        expect(b.isEmpty()).toBe(false);
        for (const v of [b.min, b.max]) expect([v.x, v.y, v.z].every(Number.isFinite)).toBe(true);
        expect(b.min.y).toBeGreaterThan(-0.1);
        expect(b.min.y).toBeLessThan(0.05);
        for (const n of named[id] ?? []) expect(o.getObjectByName(n), n).toBeTruthy();
        expect(() => (o.userData.update as ((d: number, t: number) => void) | undefined)?.(0.016, 1)).not.toThrow();
        if (id === 'krampus') {
          expect(b.max.y - b.min.y).toBeGreaterThan(2.8);
          expect(b.max.y - b.min.y).toBeLessThan(3.6);
        }
      });
    }
  }
});
