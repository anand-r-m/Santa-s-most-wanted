import * as THREE from 'three';
import type { Factory } from '../../core/assets/registry';
import { PAL, ball, box, cyl, group, mat, mesh, pStr } from './kit';

function lock(y: number, z: number): THREE.Group {
  const g = group('lock');
  g.position.set(0, y, z);
  g.add(box(0.22, 0.18, 0.08, mat(PAL.gold), 0, -0.09, 0));
  const sh = mesh(new THREE.TorusGeometry(0.07, 0.022, 4, 8, Math.PI), mat(PAL.goldShade), 0, 0.09, 0);
  g.add(sh);
  g.add(box(0.04, 0.08, 0.02, mat(PAL.ink), 0, -0.08, 0.045));
  return g;
}

/** Chimney variants: brick | clay | vent | hq. root.userData.mouth = top opening. */
export const chimney: Factory = (p) => {
  const variant = pStr(p, 'variant', 'brick');
  const locked = p.locked === true;
  const root = group('chimney');
  let h: number;
  let front = 0.4;
  if (variant === 'vent') {
    h = 0.55;
    const metal = mat(PAL.metal);
    root.add(box(0.9, h, 0.9, metal));
    root.add(box(1.0, 0.08, 1.0, mat(PAL.gastGrey), 0, h, 0));
    for (let i = 0; i < 5; i++) root.add(box(0.7, 0.04, 0.04, mat(PAL.gastDark), 0, 0.12 + i * 0.09, 0.46));
    root.add(box(0.5, 0.04, 0.5, mat(PAL.ink), 0, h + 0.08, 0));
    front = 0.5;
    root.userData.mouth = { x: 0, y: h + 0.1, z: 0 };
  } else if (variant === 'clay') {
    const lat = mat(PAL.laterite);
    const sh = mat(PAL.lateriteShade);
    root.add(cyl(0.38, 0.45, 0.4, lat, 8));
    root.add(cyl(0.3, 0.38, 0.5, sh, 8, 0, 0.4, 0));
    root.add(cyl(0.26, 0.3, 0.3, lat, 8, 0, 0.9, 0));
    root.add(cyl(0.36, 0.3, 0.1, sh, 8, 0, 1.2, 0));
    root.add(cyl(0.25, 0.25, 0.02, mat(PAL.ink), 8, 0, 1.3, 0));
    h = 1.3;
    front = 0.42;
    root.userData.mouth = { x: 0, y: h, z: 0 };
  } else {
    const hq = variant === 'hq';
    const a = hq ? mat(PAL.santaRed) : mat(PAL.brick);
    const b = hq ? mat(PAL.paper) : mat(PAL.brickShade);
    const rows = 6;
    for (let i = 0; i < rows; i++) {
      const w = 0.8 + (i === 0 ? 0.06 : 0);
      root.add(box(w, 0.2, w, i % 2 ? b : a, 0, i * 0.2, 0));
    }
    const snow = mat(hq ? PAL.peppermint : PAL.snow);
    root.add(box(1.0, 0.12, 1.0, snow, 0, 1.2, 0));
    root.add(box(0.92, 0.1, 0.92, snow, 0, 1.3, 0));
    root.add(ball(0.06, snow, 0.5, 1.22, 0.2, 0));
    root.add(box(0.12, 0.2, 0.12, snow, 0.46, 1.04, 0.5));
    root.add(box(0.12, 0.28, 0.12, snow, -0.2, 0.96, 0.5));
    root.add(box(0.5, 0.02, 0.5, mat(PAL.ink), 0, 1.4, 0));
    h = 1.4;
    root.userData.mouth = { x: 0, y: h + 0.05, z: 0 };
  }
  if (locked) root.add(lock(Math.min(0.75, h * 0.6), front + 0.04));
  return root;
};
