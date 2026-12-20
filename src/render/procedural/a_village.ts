import type { Factory, FactoryMap } from '../../core/assets/registry';
import { PAL } from './palette';
import { box, cone, cyl, glow, group, mat } from './kit';

/** Village dressing for Region 1 (see kit.ts for the contract): crates, a market stall, a clock tower and a chapel. */

/** Stacked wooden crates, ~1 × 1 m, hiding height. */
const crateStack: Factory = () => {
  const root = group('crateStack');
  const wood = mat(PAL.wood), dark = mat(PAL.woodDark), kraft = mat(PAL.kraft), snow = mat(PAL.snow);
  root.add(box(0.92, 0.8, 0.92, wood, 0, 0, 0));
  root.add(box(0.96, 0.08, 0.96, dark, 0, 0.8, 0));
  root.add(box(0.7, 0.6, 0.7, kraft, -0.08, 0.88, 0.05).rotateY(0.3));
  root.add(box(0.5, 0.5, 0.5, dark, 0.28, 0, 0.32));
  root.add(box(0.8, 0.14, 0.8, snow, -0.08, 1.48, 0.05));
  return root;
};

/** A market stall, 3 × 2 m: striped awning, counter with goods, a hanging lantern. */
const marketStall: Factory = () => {
  const root = group('marketStall');
  const wood = mat(PAL.wood), dark = mat(PAL.woodDark), red = mat(PAL.santaRed), cream = mat(PAL.beard);
  root.add(box(2.9, 2.0, 0.12, dark, 0, 0, -0.85));
  for (const x of [-1.4, 1.4]) for (const z of [-0.85, 0.85]) root.add(box(0.12, 2.1, 0.12, wood, x, 0, z));
  root.add(box(2.7, 0.85, 0.7, wood, 0, 0, 0.35));
  root.add(box(2.8, 0.08, 0.8, dark, 0, 0.85, 0.35));
  const goods = [PAL.gold, PAL.santaRed, PAL.holly, PAL.kraft, PAL.gold, PAL.peppermint];
  goods.forEach((c, i) => root.add(box(0.32, 0.28, 0.32, mat(c), -1.05 + i * 0.42, 0.93, 0.35)));
  for (let i = 0; i < 7; i++) {
    const s = box(0.42, 0.07, 1.9, i % 2 ? cream : red, -1.26 + i * 0.42, 2.1, 0);
    s.rotation.x = 0.28;
    root.add(s);
  }
  root.add(box(2.95, 0.12, 0.3, mat(PAL.snow), 0, 2.38, -0.8));
  root.add(box(0.1, 0.35, 0.1, glow(PAL.amber, 1.4), 0.9, 1.7, 0.9));
  return root;
};

/** A clock tower, 2 × 2 m footprint, ~9 m: lit clock faces on the +z and +x sides, snow-capped belfry. */
const clockTower: Factory = () => {
  const root = group('clockTower');
  const brick = mat(PAL.brick), shade = mat(PAL.brickShade), timber = mat(PAL.timber), snow = mat(PAL.snow), ink = mat(PAL.ink), face = glow(PAL.amber, 1.5);
  root.add(box(2.0, 0.5, 2.0, shade));
  root.add(box(1.7, 3.6, 1.7, brick, 0, 0.5, 0));
  root.add(box(1.85, 0.2, 1.85, timber, 0, 4.1, 0));
  root.add(box(1.6, 2.4, 1.6, timber, 0, 4.3, 0));
  for (const [rot, x, z] of [[0, 0, 0.82], [Math.PI / 2, 0.82, 0]] as const) {
    const f = cyl(0.62, 0.62, 0.1, face, 14, x, 5.0, z);
    f.rotation.set(Math.PI / 2, 0, rot);
    root.add(f);
    const hands = group('hands');
    hands.add(box(0.07, 0.42, 0.04, ink, 0, 0, 0));
    hands.add(box(0.3, 0.07, 0.04, ink, 0, 0.0, 0));
    hands.position.set(x + (z === 0 ? 0.06 : 0), 5.62, z + (z === 0 ? 0 : 0.06));
    hands.rotation.y = rot;
    root.add(hands);
  }
  root.add(box(1.8, 0.18, 1.8, snow, 0, 6.7, 0));
  root.add(box(1.0, 0.7, 1.0, shade, 0, 6.88, 0));
  root.add(cone(1.25, 1.6, mat(PAL.deepRed), 4, 0, 7.58, 0).rotateY(Math.PI / 4));
  root.add(box(0.1, 0.5, 0.1, mat(PAL.gold), 0, 9.1, 0));
  return root;
};

/** A small chapel, 6 × 2 m: nave, a steeple on the left, glowing windows and a wreath on the door. */
const villageChapel: Factory = () => {
  const root = group('villageChapel');
  const timber = mat(PAL.timber), shade = mat(PAL.timberShade), snow = mat(PAL.snow), wood = mat(PAL.wood), win = glow(PAL.amber, 1.5), red = mat(PAL.deepRed);
  root.add(box(5.6, 0.4, 1.7, mat(PAL.snowShadow)));
  root.add(box(4.0, 2.8, 1.5, timber, 0.8, 0.4, 0));
  for (const s of [-1, 1]) {
    const r = box(4.4, 0.16, 1.1, snow, 0.8, 3.2, s * 0.5);
    r.rotation.x = -s * 0.55;
    r.position.y += 0.35;
    root.add(r);
  }
  root.add(box(1.5, 4.2, 1.5, shade, -2.0, 0.4, 0));
  root.add(box(1.2, 0.9, 1.2, timber, -2.0, 4.6, 0));
  root.add(cone(1.05, 1.5, red, 4, -2.0, 5.5, 0).rotateY(Math.PI / 4));
  root.add(box(0.08, 0.6, 0.08, mat(PAL.gold), -2.0, 6.95, 0));
  root.add(box(0.32, 0.08, 0.08, mat(PAL.gold), -2.0, 7.25, 0));
  root.add(box(0.5, 0.5, 0.1, win, -2.0, 4.8, 0.61));
  root.add(box(0.9, 1.5, 0.12, wood, 1.7, 0.4, 0.76));
  root.add(box(0.5, 0.9, 0.1, win, 0.3, 1.3, 0.76));
  root.add(box(0.5, 0.9, 0.1, win, 2.9, 1.3, 0.76));
  root.add(box(0.5, 0.9, 0.1, win, -0.5, 1.3, 0.76));
  root.add(cyl(0.3, 0.3, 0.08, win, 10, 0.8, 2.4, 0.78).rotateX(Math.PI / 2));
  return root;
};

export const PROPS_VILLAGE: FactoryMap = { crateStack, marketStall, clockTower, villageChapel };
