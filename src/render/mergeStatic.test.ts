import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FACTORIES } from './procedural';
import { ball, box, glow, group, mat } from './procedural/kit';
import { mergeStatic } from './mergeStatic';

const count = (o: THREE.Object3D) => { let n = 0; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) n++; }); return n; };
const size = (o: THREE.Object3D) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o, true); return [...b.min.toArray(), ...b.max.toArray()]; };

describe('mergeStatic', () => {
  it('bakes plain colours into one mesh and keeps the glow apart', () => {
    const inner = group('inner', ball(0.2, mat(0x00ff00), 1, 2, 3));
    inner.rotation.y = 1;
    const root = group('r', box(1, 1, 1, mat(0xff0000)), inner, box(1, 1, 1, glow(0x0000ff)));
    root.position.set(5, 0, 0); // must not leak into the geometry
    const before = size(root);
    mergeStatic(root);
    expect(count(root)).toBe(2);
    size(root).forEach((v, i) => expect(v).toBeCloseTo(before[i]!, 4));
    const m = root.children.find((c) => c.name === 'merged') as THREE.Mesh;
    const c = m.geometry.getAttribute('color');
    expect([c.getX(0), c.getY(0)]).toEqual([1, 0]);
    expect([c.getX(c.count - 1), c.getY(c.count - 1)]).toEqual([0, 1]);
  });

  it('keeps the shape of every accessory, in at most 4 meshes', () => {
    for (const [id, f] of Object.entries(FACTORIES).filter(([k]) => k.startsWith('acc_'))) {
      const o = f({}), before = size(o);
      mergeStatic(o);
      size(o).forEach((v, i) => expect(v, id).toBeCloseTo(before[i]!, 4));
      expect(count(o), id).toBeLessThanOrEqual(4);
    }
  });
});
