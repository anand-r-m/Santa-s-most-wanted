import * as THREE from 'three';
import type { Factory } from '../../core/assets/registry';
import { PAL, ball, box, cyl, group, mat, mesh, pStr } from './kit';

interface GiftSpec { base: number; lit: number; ribbon: number; w: number; h: number }
const GIFTS: Record<string, GiftSpec> = {
  classic: { lit: 0xe8574f, base: 0xd6342e, ribbon: 0xf2c94c, w: 0.5, h: 0.42 },
  holly: { lit: 0x55b06e, base: 0x3f9c5a, ribbon: 0xd6342e, w: 0.5, h: 0.65 },
  snowflake: { lit: 0xb3c6ea, base: 0x8fa8d8, ribbon: 0xf7f3ea, w: 0.55, h: 0.2 },
  golden: { lit: 0xf7db7a, base: 0xf2c94c, ribbon: 0xd6342e, w: 0.62, h: 0.55 },
  star: { lit: 0xec6fa6, base: 0xe0468c, ribbon: 0x3fd0d4, w: 0.5, h: 0.48 },
};

/** Present box with crossing ribbon bands and a bow. */
export const gift: Factory = (p) => {
  const s: GiftSpec = GIFTS[pStr(p, 'variant', 'classic')] ?? { lit: 0xe8574f, base: 0xd6342e, ribbon: 0xf2c94c, w: 0.5, h: 0.42 };
  const root = group('gift');
  const { w, h } = s;
  const lid = 0.1;
  const rb = mat(s.ribbon);
  root.add(box(w, h - lid, w, mat(s.base)));
  root.add(box(w + 0.04, lid, w + 0.04, mat(s.lit), 0, h - lid, 0));
  const t = 0.09;
  root.add(box(t, h + 0.01, w + 0.02, rb, 0, 0, 0));
  root.add(box(w + 0.02, h + 0.01, t, rb, 0, 0, 0));
  root.add(box(t, lid + 0.02, w + 0.06, rb, 0, h - lid - 0.01, 0));
  root.add(box(w + 0.06, lid + 0.02, t, rb, 0, h - lid - 0.01, 0));
  for (const sx of [-1, 1]) {
    const loop = ball(0.07, rb, sx * 0.07, h + 0.05, 0, 0);
    loop.scale.set(1, 0.8, 0.6);
    root.add(loop);
  }
  root.add(box(0.07, 0.07, 0.07, rb, 0, h + 0.01, 0));
  return root;
};

/** Glass of milk + plate with cookies (or plum cake when kerala). */
export const milkCookies: Factory = (p) => {
  const root = group('milkCookies');
  root.add(cyl(0.22, 0.2, 0.03, mat(PAL.paper), 10, 0.1, 0, 0));
  if (p.kerala === true) {
    const slice = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 8, 1, false, 0, Math.PI / 2.5), mat(PAL.cocoa), 0.1, 0.08, 0);
    slice.rotation.y = 0.4;
    root.add(slice);
    root.add(ball(0.025, mat(PAL.santaRed), 0.2, 0.15, 0.02, 0));
    root.add(ball(0.025, mat(PAL.gold), 0.14, 0.15, 0.07, 0));
  } else {
    const cm = mat(PAL.kraft);
    const chip = mat(PAL.cocoa);
    ([[0.04, 0.03], [0.18, -0.04], [0.13, 0.11]] as const).forEach(([x, z], i) => {
      root.add(cyl(0.07, 0.07, 0.03, cm, 8, x, 0.03 + (i === 2 ? 0.03 : 0), z));
      root.add(box(0.02, 0.01, 0.02, chip, x + 0.02, 0.07 + (i === 2 ? 0.03 : 0), z));
    });
  }
  root.add(cyl(0.065, 0.055, 0.2, mat(PAL.ice, { opacity: 0.5 }), 8, -0.2, 0, 0.0));
  root.add(cyl(0.055, 0.05, 0.14, mat(PAL.beard), 8, -0.2, 0.02, 0));
  return root;
};

/** Noisy toys: train | duck | blocks. */
export const noisyToy: Factory = (p) => {
  const v = pStr(p, 'variant', 'train');
  const root = group('noisyToy');
  const ink = mat(PAL.ink);
  if (v === 'duck') {
    const g = mat(PAL.gold);
    const b = ball(0.14, g, 0, 0.12, 0, 1);
    b.scale.set(1, 0.8, 1.2);
    root.add(b);
    root.add(ball(0.09, g, 0, 0.26, 0.1, 1));
    root.add(box(0.07, 0.03, 0.07, mat(PAL.fireOrange), 0, 0.25, 0.2));
    root.add(box(0.02, 0.02, 0.02, ink, 0.05, 0.3, 0.16));
    root.add(box(0.02, 0.02, 0.02, ink, -0.05, 0.3, 0.16));
    root.add(box(0.08, 0.06, 0.1, mat(PAL.goldShade), 0, 0.14, -0.17));
  } else if (v === 'blocks') {
    const cols = [PAL.holly, PAL.santaRed, PAL.snow];
    cols.forEach((c, i) => {
      const bl = box(0.14, 0.14, 0.14, mat(c), (i - 1) * 0.015, i * 0.14, 0);
      bl.rotation.y = (i - 1) * 0.3;
      root.add(bl);
      root.add(box(0.07, 0.07, 0.01, mat(i === 2 ? PAL.santaRed : PAL.snow), (i - 1) * 0.015, i * 0.14 + 0.035, 0.075).rotateY(0));
    });
  } else {
    root.add(box(0.3, 0.14, 0.15, mat(PAL.santaRed), 0, 0.06, 0));
    root.add(box(0.12, 0.12, 0.15, mat(PAL.redShade), -0.09, 0.2, 0));
    root.add(cyl(0.035, 0.035, 0.1, ink, 6, 0.09, 0.2, 0));
    for (const x of [-0.09, 0.09]) for (const z of [-0.08, 0.08]) {
      const wh = cyl(0.05, 0.05, 0.03, ink, 8, x, -0.0, z);
      wh.rotation.x = Math.PI / 2;
      wh.position.y = 0.05;
      root.add(wh);
    }
  }
  return root;
};
