import * as THREE from 'three';
import { PAL, animate, ball, box, cone, cyl, glow, group, mat, mesh } from './kit';
import type { Factory } from '../../core/assets/registry';

/** Stepped, curving bone horn made of tapering segments. side = -1 left, +1 right. */
function horn(side: number): THREE.Group {
  const g = group(side < 0 ? 'hornL' : 'hornR');
  const m = mat(PAL.horn);
  let x = 0, y = 0, a = side * 1.0; // a: lean outward from vertical
  const n = 4;
  for (let i = 0; i < n; i++) {
    const r = 0.12 * (1 - i / (n + 0.5));
    const len = 0.2;
    const seg = cyl(r * 0.8, r, len, m, 6);
    seg.position.set(x, y + len / 2 * Math.cos(a), 0);
    seg.position.x = x + (len / 2) * Math.sin(a);
    seg.rotation.z = -a;
    g.add(seg);
    x += len * Math.sin(a);
    y += len * Math.cos(a);
    a -= side * 0.35; // curve back inward / up
  }
  return g;
}

function claws(side: number): THREE.Group {
  const g = group('claws');
  const m = mat(PAL.horn);
  for (let i = -1; i <= 1; i++) {
    const c = cone(0.05, 0.28, m, 4, i * 0.1, -0.1, 0.0);
    c.rotation.x = Math.PI; // point down
    c.position.set(i * 0.1 + side * 0, -0.22, 0.03);
    g.add(c);
  }
  return g;
}

export const krampus: Factory = () => {
  const root = group('krampus');
  const fur = mat(PAL.krampusFur), furS = mat(PAL.krampusFurShade);
  const body = mat(PAL.krampusBody), bodyS = mat(PAL.krampusBodyShade);
  // legs (dark, hooves)
  for (const s of [-1, 1]) {
    root.add(box(0.4, 0.5, 0.5, bodyS, s * 0.4, 0));
    root.add(box(0.36, 1.0, 0.4, body, s * 0.4, 0.5, -0.05));
  }
  // body group: torso, coat, belt, chains, lanyard
  const bodyG = group('body');
  bodyG.position.y = 1.5;
  bodyG.add(box(1.2, 0.5, 0.8, body, 0, -0.05, 0));
  bodyG.add(box(1.5, 0.9, 1.0, fur, 0, 0.35, 0.0));
  bodyG.add(box(1.9, 0.5, 1.1, furS, 0, 0.9, -0.05)); // shoulders
  bodyG.add(box(1.2, 0.7, 0.5, fur, 0, 0.55, -0.7)); // hump
  bodyG.add(box(1.3, 0.14, 1.04, mat(PAL.ink), 0, 0.0, 0.01)); // belt
  for (let i = -2; i <= 2; i++) bodyG.add(ball(0.09, mat(PAL.gold), i * 0.22, -0.04, 0.55, 0));
  // chain loops across the chest
  const chain = mat(PAL.metal);
  for (let k = 0; k < 7; k++) {
    const t = k / 6;
    const link = mesh(new THREE.TorusGeometry(0.09, 0.025, 4, 8), chain, -0.6 + t * 1.2, 0.95 - t * 0.7, 0.53);
    link.rotation.y = k % 2 ? Math.PI / 2 : 0;
    bodyG.add(link);
  }
  // G.A.S.T. lanyard + ID
  const strap = box(0.06, 0.8, 0.02, mat(PAL.gastYellow), 0.15, 0.1, 0.53);
  strap.rotation.z = 0.12;
  bodyG.add(strap);
  bodyG.add(box(0.3, 0.4, 0.03, mat(PAL.paper), 0.1, -0.15, 0.55));
  bodyG.add(box(0.3, 0.1, 0.035, mat(PAL.gastYellow), 0.1, 0.15, 0.55));
  root.add(bodyG);
  // arms
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = group(s < 0 ? 'armL' : 'armR');
    arm.position.set(s * 1.05, 2.5, 0.05);
    arm.add(box(0.4, 1.0, 0.4, fur, s * 0.1, -1.0, 0.1));
    arm.add(box(0.36, 0.9, 0.36, body, s * 0.1, -1.7, 0.3));
    const hand = box(0.5, 0.35, 0.5, bodyS, s * 0.1, -2.0, 0.35);
    arm.add(hand);
    const cl = claws(s);
    cl.position.set(s * 0.1, -1.95, 0.5);
    arm.add(cl);
    arm.rotation.x = -0.2;
    root.add(arm);
    arms.push(arm);
  }
  // head
  const head = group('head');
  head.position.set(0, 2.85, 0.35);
  head.add(box(0.8, 0.6, 0.7, body, 0, -0.3, 0));
  head.add(box(0.6, 0.25, 0.5, furS, 0, -0.55, 0.05)); // beard/mane
  for (const s of [-1, 1]) {
    head.add(box(0.2, 0.1, 0.05, glow(PAL.gastYellow, 2), s * 0.2, -0.15, 0.36));
    const h = horn(s);
    h.position.set(s * 0.3, -0.12, -0.05);
    head.add(h);
    head.add(box(0.1, 0.25, 0.1, bodyS, s * 0.48, -0.2, 0.0)); // ear
  }
  root.add(head);
  // tongue
  const tongue = group('tongue');
  tongue.position.set(0, 2.65, 0.72);
  tongue.add(box(0.14, 0.05, 0.8, glow(PAL.magenta, 1.2), 0, -0.1, 0.25));
  tongue.add(box(0.14, 0.05, 0.5, glow(PAL.magenta, 1.2), 0, -0.3, 0.6)); // drooping tip
  root.add(tongue);
  const tip = tongue.children[1];
  if (tip) tip.rotation.x = 0.4;
  animate(root, (_dt, t) => {
    const b = 1 + Math.sin(t * 1.6) * 0.02;
    bodyG.scale.set(1, b, 1);
    head.rotation.z = Math.sin(t * 0.9) * 0.08;
    tongue.rotation.z = Math.sin(t * 5) * 0.25;
    tongue.rotation.x = Math.sin(t * 3) * 0.05;
    arms.forEach((a, i) => { a.rotation.x = -0.2 + (i ? -1 : 1) * Math.sin(t * 1.6) * 0.04; });
  });
  return root;
};

export const krampusBell: Factory = () => {
  const root = group('krampusBell');
  const g = mat(PAL.gold), gs = mat(PAL.goldShade);
  root.add(cyl(0.9, 1.0, 0.1, gs, 12));
  root.add(cyl(0.7, 0.9, 0.5, g, 12, 0, 0.1));
  root.add(cyl(0.45, 0.7, 0.5, g, 12, 0, 0.6));
  root.add(cyl(0.2, 0.45, 0.35, g, 12, 0, 1.1));
  root.add(ball(0.2, gs, 0, 0.1, 0, 0));
  root.add(mesh(new THREE.TorusGeometry(0.16, 0.05, 5, 10), gs, 0, 1.6, 0));
  return root;
};
