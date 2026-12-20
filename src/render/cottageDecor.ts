/** Level-wide instanced decor for cottages: every glowing window pane is one InstancedMesh, every string-light bulb another (twinkling). */
import * as THREE from 'three';
import type { BuiltCottage } from './cottage';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3();

export function buildCottageDecor(cottages: { built: BuiltCottage; world: THREE.Matrix4 }[], windowColor: string, windowIntensity: number, pane: [number, number]): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const nPanes = cottages.reduce((a, c) => a + c.built.panes.length, 0);
  if (nPanes > 0) {
    const mat = new THREE.MeshLambertMaterial({ color: windowColor, emissive: windowColor, emissiveIntensity: windowIntensity });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.06), mat, nPanes);
    im.name = 'cottage-panes';
    let i = 0;
    for (const { built, world } of cottages)
      for (const w of built.panes) {
        m4.compose(p.set(w.x, w.y, w.z), q.setFromAxisAngle(up, (w.rotY * Math.PI) / 180), s.set(pane[0], pane[1], 1));
        im.setMatrixAt(i++, m4.premultiply(world));
      }
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    out.push(im);
  }
  const bulbs = cottages.flatMap(({ built, world }) => built.bulbs.map((b) => ({ b, world })));
  if (bulbs.length > 0) {
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ fog: false }), bulbs.length);
    im.name = 'cottage-lights';
    const base = bulbs.map(({ b }) => new THREE.Color(b.color));
    bulbs.forEach(({ b, world }, i) => im.setMatrixAt(i, m4.makeTranslation(b.x, b.y, b.z).premultiply(world)));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    const col = new THREE.Color();
    im.userData.update = (_dt: number, t: number) => {
      base.forEach((c, i) => im.setColorAt(i, col.copy(c).multiplyScalar(0.55 + 0.4 * Math.sin(t * 2.2 + i * 1.7))));
      im.instanceColor!.needsUpdate = true;
    };
    im.userData.update(0, 0);
    out.push(im);
  }
  return out;
}
