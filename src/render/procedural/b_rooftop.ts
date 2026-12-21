import * as THREE from 'three';
import { PAL, animate, ball, box, cyl, glow, group, mat, mesh, pNum } from './kit';
import type { Factory } from '../../core/assets/registry';

/** Rooftop HVAC / AC condenser unit with a dark fan grille. */
export const acUnit: Factory = () => {
  const root = group('acUnit');
  root.add(box(1.1, 0.72, 0.85, mat(PAL.gastGrey), 0, 0, 0));
  root.add(box(1.14, 0.08, 0.89, mat(PAL.gastDark), 0, 0.68, 0));
  const fan = cyl(0.28, 0.28, 0.05, mat(PAL.ink), 10, -0.18, 0.73, 0);
  root.add(fan);
  const ring = mesh(new THREE.TorusGeometry(0.29, 0.03, 5, 10).rotateX(Math.PI / 2), mat(PAL.metal), -0.18, 0.76, 0);
  root.add(ring);
  for (let i = 0; i < 3; i++) {
    root.add(box(0.32, 0.05, 0.04, mat(PAL.gastDark), 0.28, 0.18 + i * 0.16, 0.43));
  }
  return root;
};

/** Glass skylight glowing softly warm amber from the apartment below. */
export const skylight: Factory = () => {
  const root = group('skylight');
  root.add(box(1.8, 0.18, 1.3, mat(PAL.gastDark), 0, 0, 0));
  const glass = box(1.56, 0.08, 1.06, glow(PAL.amber, 0.85), 0, 0.14, 0);
  glass.castShadow = false;
  root.add(glass);
  root.add(box(0.06, 0.1, 1.12, mat(PAL.gastGrey), 0, 0.15, 0));
  root.add(box(1.62, 0.1, 0.06, mat(PAL.gastGrey), 0, 0.15, 0));
  return root;
};

/** Tall rooftop radio antenna mast with a blinking red aviation beacon. */
export const rooftopAntenna: Factory = () => {
  const root = group('rooftopAntenna');
  const dark = mat(PAL.gastDark);
  root.add(box(0.4, 0.15, 0.4, mat(PAL.gastGrey), 0, 0, 0));
  root.add(cyl(0.05, 0.11, 2.8, dark, 6, 0, 0.15, 0));
  root.add(box(0.7, 0.04, 0.04, dark, 0, 1.7, 0));
  root.add(box(0.45, 0.04, 0.04, dark, 0, 2.2, 0));
  const beaconMat = glow(PAL.santaRed, 1.8);
  const beacon = ball(0.075, beaconMat, 0, 3.0, 0, 0);
  beacon.castShadow = false;
  root.add(beacon);
  animate(root, (_dt, t) => {
    beacon.visible = Math.sin(t * 3.2) > -0.2;
  });
  return root;
};

/** Apartment electric heater (fake fireplace — Santa's "chimney" exit/entry vent sits right beside it). */
export const electricHeater: Factory = () => {
  const root = group('electricHeater');
  root.add(box(1.4, 0.95, 0.42, mat(PAL.gastDark), 0, 0, 0));
  root.add(box(1.5, 0.1, 0.5, mat(PAL.gastGrey), 0, 0.95, 0));
  const screen = box(1.05, 0.55, 0.06, mat(PAL.ink), 0, 0.22, 0.19);
  root.add(screen);
  const flame = box(0.76, 0.28, 0.04, glow(PAL.fireOrange, 1.4), 0, 0.28, 0.22);
  flame.castShadow = false;
  root.add(flame);
  // Faux-log glow bar
  root.add(cyl(0.06, 0.06, 0.65, mat(PAL.woodDark), 6, 0, 0.28, 0.21).rotateZ(Math.PI / 2));
  const led = ball(0.025, glow(PAL.dangerCyan, 1.4), 0.56, 0.8, 0.22, 0);
  root.add(led);
  animate(root, (_dt, t) => {
    flame.scale.y = 0.88 + Math.sin(t * 7.5) * 0.12;
  });
  return root;
};

/** Balcony sliding glass door showing a cool city-night backdrop. */
export const balconyDoor: Factory = () => {
  const root = group('balconyDoor');
  root.add(box(1.6, 1.9, 0.14, mat(PAL.gastGrey), 0, 0, 0));
  const pane = box(1.32, 1.62, 0.06, glow(PAL.duskBlue, 0.55), 0, 0.14, 0.05);
  pane.castShadow = false;
  root.add(pane);
  root.add(box(0.07, 1.7, 0.16, mat(PAL.gastDark), 0, 0.1, 0.01));
  root.add(box(0.06, 0.22, 0.08, mat(PAL.metal), 0.18, 0.9, 0.11));
  return root;
};

/** City apartment cat (STYLE.md §6: kraft fur with wood stripes, glowing cyan eyes). */
export const houseCat: Factory = () => {
  const root = group('houseCat');
  const fur = mat(PAL.kraft);
  const stripe = mat(PAL.wood);
  const eye = glow(PAL.dangerCyan, 1.8);
  // Body
  root.add(box(0.32, 0.26, 0.54, fur, 0, 0.14, 0));
  root.add(box(0.33, 0.06, 0.1, stripe, 0, 0.28, -0.1));
  root.add(box(0.33, 0.06, 0.1, stripe, 0, 0.28, 0.08));
  // Paws
  for (const [x, z] of [[-0.1, 0.18], [0.1, 0.18], [-0.1, -0.18], [0.1, -0.18]] as const) {
    root.add(box(0.08, 0.15, 0.09, fur, x, 0, z));
  }
  // Head
  const head = group('head');
  head.position.set(0, 0.34, 0.26);
  head.add(box(0.28, 0.24, 0.24, fur, 0, 0, 0));
  // Ears
  const earGeo = new THREE.ConeGeometry(0.06, 0.11, 4);
  const eL = mesh(earGeo, stripe, -0.09, 0.16, 0);
  const eR = mesh(earGeo, stripe, 0.09, 0.16, 0);
  head.add(eL, eR);
  // Glowing cyan eyes
  head.add(ball(0.032, eye, -0.07, 0.03, 0.125, 0));
  head.add(ball(0.032, eye, 0.07, 0.03, 0.125, 0));
  head.add(ball(0.02, mat(PAL.neonPink), 0, -0.03, 0.13, 0));
  root.add(head);
  // Tail
  const tail = cyl(0.03, 0.04, 0.36, stripe, 6, 0, 0.32, -0.32);
  tail.rotation.x = -0.55;
  root.add(tail);
  animate(root, (_dt, t) => {
    tail.rotation.z = Math.sin(t * 4) * 0.28;
    head.rotation.y = Math.sin(t * 1.4) * 0.22;
  });
  return root;
};

/** Security guard peaked cap (for acc_cast). */
export const guardCap: Factory = (p) => {
  const s = pNum(p, 'size', 1);
  return group('acc_guard_cap',
    cyl(0.23 * s, 0.24 * s, 0.14 * s, mat(PAL.nightNavy), 10, 0, 0.04 * s, 0),
    cyl(0.245 * s, 0.245 * s, 0.035 * s, mat(PAL.gastYellow), 10, 0, 0.02 * s, 0),
    box(0.24 * s, 0.03 * s, 0.18 * s, mat(PAL.ink), 0, 0.01 * s, 0.18 * s),
    box(0.05 * s, 0.06 * s, 0.02 * s, mat(PAL.gold), 0, 0.1 * s, 0.24 * s),
  );
};

/** Security guard baton (for acc_cast). */
export const guardBaton: Factory = (p) => {
  const s = pNum(p, 'size', 1);
  const body = cyl(0.028 * s, 0.032 * s, 0.52 * s, mat(PAL.ink), 6, 0, 0.18 * s, 0);
  const grip = cyl(0.034 * s, 0.034 * s, 0.14 * s, mat(PAL.gastDark), 6, 0, -0.04 * s, 0);
  const tip = ball(0.034 * s, mat(PAL.gastGrey), 0, 0.44 * s, 0, 0);
  return group('acc_baton', body, grip, tip);
};
