/** Santa accessories. Sized for a ~1.4 m chibi (head ≈ 0.45 m). Positioned on bones via assets.json attach. */
import * as THREE from 'three';
import type { FactoryMap } from '../../core/assets/registry';
import { PAL, ball, box, cyl, group, mat, mesh, pNum } from './kit';

/**
 * Units = bone-local model units of the Kenney character (head cube ≈ 0.45 wide, origin at the neck,
 * top of head y≈0.45, face toward +z; torso origin at the hips-top, shoulders y≈+0.17). Measured with
 * tools/inspect-bones.mjs. attach.scale stays 1; tune `pos` in assets.json.
 */

/** Soft tube: spheres at the points joined by cylinders (radius per point). */
function softTube(name: string, pts: [number, number, number][], radii: number[], m: THREE.Material): THREE.Group {
  const g = group(name);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length; i++) {
    const p = new THREE.Vector3(...pts[i]!);
    g.add(ball(radii[i]!, m, p.x, p.y, p.z, 1));
    if (i === 0) continue;
    const q = new THREE.Vector3(...pts[i - 1]!);
    const d = p.clone().sub(q);
    const c = mesh(new THREE.CylinderGeometry(radii[i]!, radii[i - 1]!, d.length(), 8), m, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    c.quaternion.setFromUnitVectors(up, d.normalize());
    g.add(c);
  }
  return g;
}

/**
 * Floppy hat. Pivot = centre of the crown (head-local 0, 0.41, -0.04): put it there with attach.pos and
 * resize with attach.scale (scales about the crown, so the hat stays on the head).
 */
function santaHat(): THREE.Object3D {
  const red = mat(PAL.santaRed);
  const fur = mat(PAL.beard);
  // Thin, fluffy trim: a slim core ring + a row of small puffs (alternating up/down) instead of one fat torus.
  const band = group('hat_band');
  band.add(mesh(new THREE.TorusGeometry(0.212, 0.022, 5, 16).rotateX(Math.PI / 2), fur, 0, 0, 0));
  const PUFFS = 16;
  for (let i = 0; i < PUFFS; i++) {
    const a = (i / PUFFS) * Math.PI * 2;
    const r = 0.218 + (i % 2 ? 0.006 : 0);
    const puff = ball(i % 2 ? 0.03 : 0.036, fur, Math.sin(a) * r, (i % 2 ? 0.012 : -0.008), Math.cos(a) * r, 0);
    puff.scale.set(1, 0.85, 1);
    band.add(puff);
  }
  band.rotation.x = 0.2; // back of the brim dips, front rides up
  band.scale.set(1, 1, 1.05);
  const cone = softTube('hat_cone', [[0, 0.03, -0.01], [0, 0.14, -0.04], [0.08, 0.22, -0.08], [0.19, 0.23, -0.13]], [0.2, 0.16, 0.11, 0.06], red);
  const pom = group('hat_pom', ball(0.07, fur, 0.27, 0.16, -0.16, 1), ball(0.04, fur, 0.3, 0.19, -0.14, 0), ball(0.04, fur, 0.24, 0.13, -0.19, 0));
  const inner = group('hat_inner', band, cone, pom);
  inner.position.set(0, 0, 0);
  return group('acc_santa_hat', inner);
}

/**
 * Small fluffy beard from the chin to mid-chest. Pivot = front of the chin (head-local ≈ 0, 0.05, 0.17);
 * it hangs down (-y) from there. Resize with attach.scale (about the chin); it must stay clear of the belt.
 */
function beard(): THREE.Object3D {
  const white = mat(PAL.beard);
  const shade = mat(0xdcd6c8);
  const parts: THREE.Object3D[] = [];
  const blob = (r: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material = white) => {
    const b = ball(r, m, x, y, z, 1);
    b.scale.set(sx, sy, sz);
    parts.push(b);
  };
  blob(0.05, -0.1, 0.0, -0.06, 1, 1.2, 1);          // cheeks
  blob(0.05, 0.1, 0.0, -0.06, 1, 1.2, 1);
  blob(0.09, 0, -0.02, 0, 1.2, 1.0, 0.75);          // main mass at the chin
  blob(0.08, 0, -0.07, 0.025, 1.1, 1.1, 0.8, shade); // tuft on the upper chest
  blob(0.045, 0, -0.115, 0.04, 1, 1.3, 0.8);         // tip, mid-chest
  return group('acc_beard', ...parts);
}

/** Belly + belt, on the torso bone. */
function belly(): THREE.Object3D {
  const b = ball(0.18, mat(PAL.santaRed), 0, 0.03, 0.09, 1);
  b.scale.set(1.12, 0.8, 0.7);
  const belt = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12), mat(PAL.ink), 0, -0.035, 0);
  belt.scale.set(1, 1, 0.85);
  const buckle = box(0.075, 0.06, 0.03, mat(PAL.gold), 0, -0.065, 0.17);
  return group('acc_belly', b, belt, buckle);
}

/** Small sack on the back; its tied neck ends at shoulder height (torso-local y ≈ +0.17). */
function sack(): THREE.Object3D {
  const kraft = mat(PAL.kraft);
  const shade = mat(PAL.kraftShade);
  const bag = ball(0.16, kraft, 0, -0.06, -0.25, 1);
  bag.scale.set(1, 1.15, 0.85);
  const neck = cyl(0.045, 0.075, 0.07, shade, 6, 0, 0.1, -0.25);
  const tie = mesh(new THREE.TorusGeometry(0.055, 0.017, 4, 8).rotateX(Math.PI / 2), mat(PAL.gold), 0, 0.15, -0.25);
  const root = group('acc_sack', bag, neck, tie);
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
