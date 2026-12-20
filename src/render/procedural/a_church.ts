import * as THREE from 'three';
import type { Factory } from '../../core/assets/registry';
import { PAL, box, cone, cyl, glow, group, mat, mesh } from './kit';

/** Kerala-style white church facade (~6 x 8 m), front faces +Z. */
export const churchFacade: Factory = (p) => {
  const lit = p.lit !== false;
  const root = group('churchFacade');
  const snow = mat(PAL.snow);
  const sh = mat(PAL.snowShadow);
  const lat = mat(PAL.laterite);
  const wood = mat(PAL.wood);
  const win = lit ? glow(PAL.amber, 1.6) : mat(PAL.deepBlue);
  root.add(box(6.4, 0.5, 1.6, lat));
  root.add(box(5.4, 4.0, 1.2, snow, 0, 0.5, 0));
  root.add(box(5.6, 0.2, 1.4, sh, 0, 4.5, 0));
  root.add(box(4.0, 1.5, 1.0, snow, 0, 4.7, 0));
  root.add(box(4.2, 0.15, 1.2, sh, 0, 6.2, 0));
  root.add(box(2.6, 1.0, 0.9, snow, 0, 6.35, 0));
  root.add(box(2.8, 0.12, 1.1, sh, 0, 7.35, 0));
  root.add(box(1.2, 0.5, 0.8, snow, 0, 7.47, 0));
  // pilasters
  for (const x of [-2.4, 2.4]) root.add(box(0.3, 4.0, 0.15, sh, x, 0.5, 0.65));
  // belfry towers
  for (const x of [-2.2, 2.2]) {
    root.add(box(0.9, 1.5, 0.9, snow, x, 4.7, 0));
    root.add(box(0.5, 0.7, 0.1, mat(PAL.ink), x, 5.2, 0.46));
    const roof = cone(0.75, 0.8, lat, 4, x, 6.2, 0);
    roof.rotation.y = Math.PI / 4;
    root.add(roof);
  }
  // cross
  root.add(box(0.1, 0.9, 0.1, mat(PAL.gold), 0, 7.97, 0));
  root.add(box(0.5, 0.1, 0.1, mat(PAL.gold), 0, 8.3, 0));
  // door
  root.add(box(1.4, 1.6, 0.12, wood, 0, 0.5, 0.62));
  const arch = mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 10, 1, false, 0, Math.PI), wood, 0, 2.1, 0.62);
  arch.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  root.add(arch);
  root.add(box(0.06, 1.9, 0.14, mat(PAL.woodDark), 0, 0.5, 0.63));
  // windows
  for (const x of [-1.8, 1.8]) {
    root.add(box(0.6, 1.0, 0.1, win, x, 1.9, 0.62));
    root.add(cyl(0.3, 0.3, 0.1, win, 8, x, 2.9, 0.62).rotateX(Math.PI / 2));
  }
  const rose = cyl(0.45, 0.45, 0.1, win, 10, 0, 4.9, 0.55);
  rose.rotation.x = Math.PI / 2;
  root.add(rose);
  root.add(box(0.4, 0.6, 0.1, win, 0, 6.6, 0.47));
  return root;
};
