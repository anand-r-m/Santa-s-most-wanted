import * as THREE from 'three';
import type { Factory } from '../../core/assets/registry';
import { PAL, animate, box, cyl, glow, group, mat, mesh, pNum } from './kit';

/**
 * Interior fireplace (2 m wide, faces +z): brick surround, wood mantel, dark firebox with logs and a
 * flickering emissive flame. root.userData.mouth = where Santa drops in / climbs out (firebox centre).
 */
export const fireplace: Factory = (p) => {
  const w = pNum(p, 'width', 2);
  const h = 1.5;
  const d = 0.8;
  const root = group('fireplace');
  const brick = mat(PAL.brick);
  const shade = mat(PAL.brickShade);
  const open = 0.9, openH = 0.85;
  const side = (w - open) / 2;
  // Surround: two side columns + a lintel, a back wall and a chimney breast above the mantel.
  root.add(box(side, openH, d, brick, -(open + side) / 2, 0, 0));
  root.add(box(side, openH, d, brick, (open + side) / 2, 0, 0));
  root.add(box(w, h - openH - 0.12, d, shade, 0, openH, 0));
  root.add(box(w * 0.7, 0.9, d * 0.7, brick, 0, h, -d * 0.15));
  root.add(box(open, openH, 0.12, mat(PAL.ink), 0, 0, -d / 2 + 0.06));
  // Mantel + hearth slab.
  root.add(box(w + 0.16, 0.12, d + 0.12, mat(PAL.wood), 0, h - 0.12, 0.04));
  root.add(box(w + 0.2, 0.06, 0.5, mat(PAL.woodDark), 0, 0, d / 2 + 0.2));
  // Logs.
  const logM = mat(PAL.woodDark);
  for (const [x, r] of [[-0.15, 0.4], [0.15, -0.4]] as const) {
    const log = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 6), logM, x, 0.09, 0);
    log.rotation.set(0, r, Math.PI / 2);
    root.add(log);
  }
  // Flame: two stacked emissive cones that flicker.
  const flame = group('anim:flame');
  flame.add(mesh(new THREE.ConeGeometry(0.22, 0.5, 5), glow(PAL.fireOrange, 1.6), 0, 0.37, 0));
  flame.add(mesh(new THREE.ConeGeometry(0.12, 0.32, 5), glow(PAL.amber, 1.6), 0.05, 0.3, 0.06));
  flame.traverse((o) => ((o as THREE.Mesh).castShadow = false));
  root.add(flame);
  // Two stockings on the mantel.
  for (const x of [-0.55, 0.55]) {
    root.add(box(0.16, 0.26, 0.05, mat(PAL.santaRed), x, h - 0.4, d / 2 + 0.08));
    root.add(box(0.18, 0.07, 0.06, mat(PAL.beard), x, h - 0.17, d / 2 + 0.08));
    root.add(cyl(0.02, 0.02, 0.02, mat(PAL.gold), 4, x, h - 0.12, d / 2 + 0.08));
  }
  root.userData.mouth = { x: 0, y: 0.4, z: 0 };
  animate(root, (_dt, t) => {
    const f = 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06;
    flame.scale.set(1 + Math.sin(t * 9.1) * 0.05, f, 1);
  });
  return root;
};
