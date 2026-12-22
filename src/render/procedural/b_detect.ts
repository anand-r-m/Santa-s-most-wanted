import * as THREE from 'three';
import { PAL, additive, animate, box, ball, cyl, glow, group, mat, mesh, pNum } from './kit';
import type { Factory } from '../../core/assets/registry';

/** Open cone from apex (local origin) extending along +Z for `len`, half-angle `ang`. */
function beamGeo(len: number, ang: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(Math.tan(ang) * len, len, 12, 1, true);
  g.translate(0, -len / 2, 0);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Flat ground disc + thin solid edge ring, lying at y=0 of the returned group. */
function groundZone(r: number, name: string): THREE.Group {
  const disc = mesh(new THREE.CircleGeometry(r, 24), additive(PAL.dangerCyan, 0.35));
  disc.rotation.x = -Math.PI / 2;
  disc.castShadow = false;
  const edge = mesh(new THREE.RingGeometry(r * 0.94, r, 32), mat(PAL.dangerCyan, { side: THREE.DoubleSide }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.01;
  edge.castShadow = false;
  const g = group(name, disc, edge);
  g.position.y = 0.03;
  return g;
}

export const surveillanceDrone: Factory = (p) => {
  const hover = pNum(p, 'hover', 4);
  const R = pNum(p, 'coneRadius', 1.6);
  const root = group('surveillanceDrone');
  const body = group('anim:body');
  body.position.y = hover;
  body.add(cyl(0.3, 0.38, 0.2, mat(PAL.gastGrey), 8, 0, -0.1));
  body.add(cyl(0.39, 0.39, 0.06, mat(PAL.gastYellow), 8, 0, -0.03));
  body.add(box(0.3, 0.1, 0.3, mat(PAL.gastGreyShade), 0, 0.1));
  body.add(ball(0.04, glow(PAL.santaRed, 2), 0.14, 0.2, 0.14, 0));
  body.add(ball(0.09, glow(PAL.dangerCyan, 2), 0, -0.16, 0.12, 1));
  const rotors: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const x = Math.cos(a), z = Math.sin(a);
    const arm = box(0.4, 0.05, 0.05, mat(PAL.gastDark), 0, 0);
    arm.position.set(x * 0.3, 0.02, z * 0.3);
    arm.rotation.y = -a;
    body.add(arm);
    body.add(cyl(0.03, 0.03, 0.08, mat(PAL.gastDark), 6, x * 0.45, 0, z * 0.45));
    const rotor = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 12), mat(PAL.moonBlue, { opacity: 0.7 }), x * 0.45, 0.1, z * 0.45);
    rotor.castShadow = false;
    rotor.name = 'anim:rotor';
    rotors.push(rotor);
    body.add(rotor);
  }
  root.add(body);
  // detection cone: apex at eye (y=hover), base on the ground
  const c = new THREE.ConeGeometry(R, hover, 16, 1, true);
  const cn = mesh(c, additive(PAL.dangerCyan, 0.16), 0, hover / 2, 0);
  cn.name = 'cone';
  cn.castShadow = false;
  root.add(cn);
  root.add(groundZone(R, 'ring'));
  animate(root, (_dt, t) => {
    body.position.y = hover + Math.sin(t * 2) * 0.08;
    rotors.forEach((r, i) => { r.rotation.y = t * 40 * (i % 2 ? 1 : -1); });
  });
  return root;
};

/** `bare`: only the mount and lamp head, on a pole (`height`), aimed at the ground `aimAt` m ahead; the game draws the light and turns `head`. */
export const searchlight: Factory = (p) => {
  const range = pNum(p, 'range', 10);
  const ang = 0.35;
  const bare = p.bare === true;
  const H = pNum(p, 'height', 1.5);
  const root = group('searchlight');
  const dark = mat(PAL.gastDark);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = box(0.08, 1.1, 0.08, dark);
    leg.position.set(Math.sin(a) * 0.3, 0.55, Math.cos(a) * 0.3);
    leg.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3);
    root.add(leg);
  }
  root.add(cyl(0.12, 0.12, H - 1.15, mat(PAL.gastGrey), 8, 0, 1.05));
  root.add(box(0.5, 0.06, 0.5, mat(PAL.gastYellow), 0, 0.02));
  const head = group('head');
  head.position.y = H;
  head.add(box(0.5, 0.08, 0.3, dark, 0, -0.26));
  head.add(box(0.06, 0.4, 0.3, dark, -0.27, -0.2));
  head.add(box(0.06, 0.4, 0.3, dark, 0.27, -0.2));
  const pitch = bare ? Math.atan2(H, pNum(p, 'aimAt', 3)) : Math.asin(Math.min(1, H / range));
  const aim = group('aim');
  aim.rotation.x = pitch;
  const drum = cyl(0.22, 0.26, 0.5, mat(PAL.gastGrey), 10);
  drum.rotation.x = Math.PI / 2;
  drum.position.z = 0.05;
  aim.add(drum);
  const lens = cyl(0.19, 0.19, 0.04, glow(PAL.dangerCyan, 2), 10);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.31;
  aim.add(lens);
  const bg = beamGeo(range, ang);
  bg.translate(0, 0, 0.32);
  bg.rotateX(pitch);
  const pos = bg.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(pos.getY(i), -H + 0.03));
  const beam = mesh(bg, additive(PAL.dangerCyan, 0.16));
  beam.name = 'beam';
  beam.castShadow = false;
  head.add(aim);
  root.add(head);
  if (bare) return root;
  head.add(beam);
  const spotR = Math.tan(ang) * range;
  const spot = groundZone(spotR, 'spot');
  spot.position.set(0, -H + 0.03, Math.sqrt(Math.max(0, range * range - H * H)));
  head.add(spot);
  animate(root, (_dt, t) => { head.rotation.y = Math.sin(t * 0.5) * (40 * Math.PI) / 180; });
  return root;
};

export const scannerGate: Factory = () => {
  const root = group('scannerGate');
  const grey = mat(PAL.gastGrey);
  for (const s of [-1, 1]) {
    root.add(box(0.3, 2.2, 0.5, grey, s * 0.95, 0));
    root.add(box(0.36, 0.12, 0.56, mat(PAL.gastDark), s * 0.95, 0));
    const strip = box(0.04, 1.8, 0.1, glow(PAL.dangerCyan, 1.8), -s * 0.12 + s * 0.95, 0.2);
    strip.name = 'sensor';
    root.add(strip);
  }
  root.add(box(2.2, 0.3, 0.55, mat(PAL.gastYellow), 0, 2.1));
  root.add(box(2.2, 0.05, 0.57, mat(PAL.ink), 0, 2.22));
  root.add(box(0.5, 0.1, 0.57, mat(PAL.ink), 0, 2.2));
  return root;
};

export const smartSpeaker: Factory = () => {
  const root = group('smartSpeaker');
  root.add(cyl(0.1, 0.12, 0.28, mat(PAL.gastDark), 10));
  root.add(cyl(0.105, 0.105, 0.03, glow(PAL.dangerCyan, 1.8), 10, 0, 0.26));
  return root;
};
