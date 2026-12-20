/** Santa accessories. Sized for a ~1.4 m chibi (head ≈ 0.45 m). Positioned on bones via assets.json attach. */
import * as THREE from 'three';
import type { FactoryMap } from '../../core/assets/registry';
import { PAL, ball, box, cone, cyl, group, mat, mesh, pNum } from './kit';

function santaHat(p: Record<string, unknown>): THREE.Object3D {
  const s = pNum(p, 'size', 1);
  const red = mat(PAL.santaRed);
  const fur = mat(PAL.beard);
  const brim = mesh(new THREE.TorusGeometry(0.21 * s, 0.06 * s, 5, 10).rotateX(Math.PI / 2), fur, 0, 0.03 * s, 0);
  const body = cone(0.2 * s, 0.38 * s, red, 8, 0, 0.03 * s, 0);
  body.rotation.x = -0.35;
  body.position.z = -0.04 * s;
  const bobble = ball(0.065 * s, fur, 0, 0.36 * s, -0.16 * s);
  return group('acc_santa_hat', brim, body, bobble);
}

function beard(p: Record<string, unknown>): THREE.Object3D {
  const s = pNum(p, 'size', 1);
  const white = mat(PAL.beard);
  const shade = mat(0xdcd6c8);
  const main = mesh(new THREE.IcosahedronGeometry(0.2 * s, 0), white, 0, -0.05 * s, 0.02 * s);
  main.scale.set(1.15, 1.2, 0.6);
  const tip = cone(0.12 * s, 0.16 * s, shade, 6, 0, -0.3 * s, 0.02 * s);
  tip.rotation.x = Math.PI;
  tip.position.y = -0.14 * s;
  const tash = box(0.22 * s, 0.05 * s, 0.06 * s, white, 0, 0.06 * s, 0.1 * s);
  return group('acc_beard', main, tip, tash);
}

function belly(p: Record<string, unknown>): THREE.Object3D {
  const s = pNum(p, 'size', 1);
  const b = ball(0.24 * s, mat(PAL.santaRed), 0, 0, 0.05 * s, 1);
  b.scale.set(1.1, 0.95, 0.9);
  const belt = mesh(new THREE.CylinderGeometry(0.255 * s, 0.255 * s, 0.07 * s, 12), mat(PAL.ink), 0, -0.04 * s, 0.05 * s);
  belt.scale.set(1.1, 1, 0.92);
  const buckle = box(0.1 * s, 0.08 * s, 0.03 * s, mat(PAL.gold), 0, -0.08 * s, 0.27 * s);
  return group('acc_belly', b, belt, buckle);
}

function sack(p: Record<string, unknown>): THREE.Object3D {
  const s = pNum(p, 'size', 1);
  const kraft = mat(PAL.kraft);
  const shade = mat(PAL.kraftShade);
  const bag = ball(0.26 * s, kraft, 0, 0.26 * s, 0, 1);
  bag.scale.set(1, 1.15, 0.85);
  const neck = cyl(0.06 * s, 0.1 * s, 0.1 * s, shade, 6, 0, 0.52 * s, 0);
  const tie = mesh(new THREE.TorusGeometry(0.07 * s, 0.02 * s, 4, 8).rotateX(Math.PI / 2), mat(PAL.gold), 0, 0.56 * s, 0);
  const g1 = box(0.12 * s, 0.1 * s, 0.1 * s, mat(PAL.santaRed), -0.06 * s, 0.6 * s, 0);
  g1.rotation.z = 0.4;
  const g2 = box(0.1 * s, 0.12 * s, 0.1 * s, mat(PAL.holly), 0.07 * s, 0.6 * s, 0.02 * s);
  g2.rotation.z = -0.3;
  const root = group('acc_sack', bag, neck, tie, g1, g2);
  root.userData.bounce = true;
  return root;
}

/** Candy-cane weapon: 8 alternating stripe segments + hook. Pivot at the grip. */
function candyCane(p: Record<string, unknown>): THREE.Object3D {
  const s = pNum(p, 'size', 1);
  const red = mat(PAL.santaRed);
  const white = mat(PAL.beard);
  const g = group('acc_candy_cane');
  const segH = 0.08 * s;
  for (let i = 0; i < 8; i++) g.add(cyl(0.035 * s, 0.035 * s, segH, i % 2 ? red : white, 6, 0, i * segH, 0));
  const hookTop = 8 * segH;
  for (let i = 0; i < 5; i++) {
    const a = (i / 4) * Math.PI;
    const seg = ball(0.04 * s, i % 2 ? white : red, 0.1 * s - Math.cos(a) * 0.1 * s, hookTop + Math.sin(a) * 0.1 * s, 0, 0);
    g.add(seg);
  }
  return g;
}

export const SANTA_ACC: FactoryMap = {
  acc_santa_hat: santaHat,
  acc_beard: beard,
  acc_belly: belly,
  acc_sack: sack,
  acc_candy_cane: candyCane,
};
