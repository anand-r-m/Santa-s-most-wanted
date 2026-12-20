import * as THREE from 'three';
import type { Factory } from '../../core/assets/registry';
import { PAL, box, glow, group, mat, mesh } from './kit';

/** Kerala kettuvallam houseboat, ~8 m long (along Z) x 2.4 m wide. Pivot at waterline centre. */
export const houseboat: Factory = () => {
  const root = group('houseboat');
  const hull = mat(PAL.woodDark);
  const trim = mat(PAL.wood);
  // hull slices, curved up at both ends
  const widths = [1.1, 1.9, 2.3, 2.4, 2.4, 2.3, 1.9, 1.1];
  const tops = [1.05, 0.7, 0.5, 0.45, 0.45, 0.5, 0.7, 1.05];
  widths.forEach((w, i) => {
    const z = i - 3.5;
    const top = tops[i] ?? 0.5;
    root.add(box(w, top + 0.3, 1.0, i % 2 ? hull : trim, 0, -0.3, z));
  });
  // prow/stern curls
  root.add(box(0.5, 0.25, 0.4, trim, 0, 1.05, 3.9));
  root.add(box(0.5, 0.25, 0.4, trim, 0, 1.05, -3.9));
  // deck
  root.add(box(2.0, 0.05, 5.6, mat(PAL.lateriteShade), 0, 0.45, 0));
  root.userData.deck = { w: 2.0, d: 5.6, y: 0.5 };
  // cabin posts + low walls
  const kr = mat(PAL.kraftShade);
  for (const sx of [-1, 1]) {
    for (const z of [-2.2, 0, 2.2]) root.add(box(0.1, 1.0, 0.1, trim, sx * 1.0, 0.5, z));
    root.add(box(0.06, 0.45, 4.5, kr, sx * 1.0, 0.5, 0));
    for (const z of [-1.1, 1.1]) root.add(mesh(new THREE.BoxGeometry(0.04, 0.4, 0.55), glow(PAL.amber, 1.6), sx * 1.04, 1.15, z));
  }
  // arched roof, stepped, alternating woven rings
  const tiers: Array<[number, number, number]> = [[2.5, 0.16, 1.5], [2.1, 0.16, 1.65], [1.5, 0.16, 1.8], [0.8, 0.14, 1.94]];
  for (let r = 0; r < 9; r++) {
    const m = r % 2 ? mat(PAL.kraftShade) : mat(PAL.kraft);
    const z = (r - 4) * 0.52;
    for (const [w, h, y] of tiers) root.add(box(w, h, 0.5, m, 0, y, z));
  }
  root.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.8, 5), trim, 0, 2.1, 0).rotateX(Math.PI / 2));
  return root;
};
