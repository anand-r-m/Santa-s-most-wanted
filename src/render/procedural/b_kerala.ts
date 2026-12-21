import * as THREE from 'three';
import type { Factory } from '../../core/assets/registry';
import { PAL, box, glow, group, mat, mesh } from './kit';

/** Traditional Kerala tiled-roof house with sit-out verandah, ~3.8 × 2.8 m. Pivot at base centre. */
export const keralaHouse: Factory = (opts) => {
  const root = group('keralaHouse');
  const alt = Boolean(opts?.alt);
  const wallCol = alt ? PAL.keralaWallShade : PAL.keralaWall;
  const roofCol = alt ? PAL.brickShade : PAL.laterite;
  const trimCol = PAL.woodDark;
  const plinth = mat(PAL.lateriteShade);
  const wall = mat(wallCol);
  const roof = mat(roofCol);
  const roofShade = mat(PAL.lateriteShade);
  const wood = mat(trimCol);
  const pillar = mat(PAL.kasavu);

  // Raised laterite plinth
  root.add(box(3.8, 0.35, 2.8, plinth, 0, 0, 0));
  // Main house body (set back to leave a front sit-out verandah)
  root.add(box(3.4, 1.75, 1.9, wall, 0, 0.35, -0.35));
  // Sit-out step + verandah pillars
  root.add(box(1.1, 0.18, 0.35, plinth, 0, 0, 1.45));
  for (const x of [-1.45, -0.55, 0.55, 1.45]) {
    root.add(box(0.14, 1.55, 0.14, pillar, x, 0.35, 1.18));
    root.add(box(0.2, 0.12, 0.2, wood, x, 1.78, 1.18));
  }
  // Low verandah bench (charupadi-style)
  root.add(box(0.85, 0.32, 0.35, wood, -1.0, 0.35, 1.05));
  root.add(box(0.85, 0.32, 0.35, wood, 1.0, 0.35, 1.05));
  // Front door + warm glowing windows
  root.add(box(0.65, 1.2, 0.08, wood, 0, 0.35, 0.62));
  const winGlow = glow(PAL.amber, 1.35);
  for (const x of [-0.95, 0.95]) {
    root.add(box(0.56, 0.52, 0.08, wood, x, 0.95, 0.62));
    root.add(mesh(new THREE.BoxGeometry(0.42, 0.38, 0.05), winGlow, x, 1.21, 0.65));
  }
  for (const sx of [-1, 1]) {
    root.add(mesh(new THREE.BoxGeometry(0.05, 0.38, 0.44), winGlow, sx * 1.72, 1.2, -0.35));
  }
  // Stepped sloped Mangalore tile roof overhanging the sit-out
  const tiers: [number, number, number, number][] = [
    [4.2, 0.22, 3.25, 1.92],
    [3.85, 0.22, 2.75, 2.14],
    [3.35, 0.22, 2.15, 2.36],
    [2.75, 0.2, 1.5, 2.58],
    [2.05, 0.18, 0.85, 2.78],
  ];
  tiers.forEach(([w, h, d, y], i) => {
    root.add(box(w, h, d, i % 2 ? roofShade : roof, 0, y, 0.02));
  });
  // Ridge cap
  root.add(box(2.1, 0.14, 0.24, wood, 0, 2.94, 0.02));
  return root;
};

/** Small roadside Kerala shop with awning and colourful string lights. Pivot at base centre. */
export const keralaShop: Factory = () => {
  const root = group('keralaShop');
  root.add(box(2.8, 0.25, 2.0, mat(PAL.lateriteShade), 0, 0, 0));
  root.add(box(2.6, 1.8, 1.7, mat(PAL.keralaWall), 0, 0.25, -0.1));
  // Open shop counter + warm interior glow
  root.add(mesh(new THREE.BoxGeometry(1.9, 1.0, 0.08), glow(PAL.amber, 1.25), 0, 1.2, 0.74));
  root.add(box(2.0, 0.65, 0.45, mat(PAL.wood), 0, 0.25, 0.82));
  // Striped awning
  const awCols = [PAL.magenta, PAL.kasavu, PAL.lanternCyan, PAL.kasavu, PAL.santaRed];
  awCols.forEach((c, i) => {
    const seg = box(0.54, 0.08, 0.85, mat(c), -1.08 + i * 0.54, 1.75, 1.02);
    seg.rotation.x = 0.22;
    root.add(seg);
  });
  // Roof
  root.add(box(2.95, 0.22, 2.15, mat(PAL.laterite), 0, 2.05, -0.05));
  root.add(box(2.4, 0.2, 1.6, mat(PAL.lateriteShade), 0, 2.27, -0.05));
  // String light bulbs along the awning front
  const bulbCols = [PAL.gold, PAL.magenta, PAL.lanternCyan, PAL.amber, PAL.redLit];
  bulbCols.forEach((c, i) => {
    root.add(mesh(new THREE.SphereGeometry(0.06, 6, 4), glow(c, 1.4), -1.0 + i * 0.5, 1.62, 1.42));
  });
  return root;
};

/** Broad-leaf banana plant (~1.9 m tall). Pivot at base centre. */
export const bananaPlant: Factory = () => {
  const root = group('bananaPlant');
  const stem = mat(PAL.palmShade);
  const leaf = mat(PAL.palm);
  const leafLight = mat(PAL.holly);
  root.add(mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.15, 6), stem, 0, 0.57, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.08, 0);
    pivot.rotation.y = a;
    const blade = box(0.32, 0.04, 1.05, i % 2 ? leaf : leafLight, 0, 0.05, 0.5);
    blade.rotation.x = 0.25 + (i % 3) * 0.12;
    pivot.add(blade);
    root.add(pivot);
  }
  return root;
};

/** Narrow Kerala country canoe (vallam), ~3.2 m long along Z. Pivot at waterline centre. */
export const vallamBoat: Factory = () => {
  const root = group('vallamBoat');
  const wood = mat(PAL.woodDark);
  const trim = mat(PAL.wood);
  const segs: [number, number, number][] = [
    [0.32, 0.26, -1.35],
    [0.62, 0.24, -0.75],
    [0.74, 0.22, 0],
    [0.62, 0.24, 0.75],
    [0.32, 0.26, 1.35],
  ];
  segs.forEach(([w, h, z], i) => {
    root.add(box(w, h, 0.65, i % 2 ? trim : wood, 0, -0.04, z));
  });
  // upturned prow & stern tips
  root.add(box(0.18, 0.24, 0.3, wood, 0, 0.18, -1.6));
  root.add(box(0.18, 0.24, 0.3, wood, 0, 0.18, 1.6));
  // seat planks
  root.add(box(0.64, 0.05, 0.22, trim, 0, 0.18, -0.45));
  root.add(box(0.64, 0.05, 0.22, trim, 0, 0.18, 0.45));
  // small bow lamp
  root.add(mesh(new THREE.SphereGeometry(0.08, 6, 4), glow(PAL.amber, 1.4), 0, 0.45, 1.55));
  return root;
};

/** Kitchen wood-stove clay smoke vent (Kerala chimney replacement). Pivot at base centre. */
export const woodStoveVent: Factory = (opts) => {
  const root = group('woodStoveVent');
  const locked = Boolean(opts?.locked);
  const clay = mat(PAL.laterite);
  const dark = mat(PAL.woodDark);
  const ash = mat(PAL.gastDark);
  // Base clay hearth collar
  root.add(box(0.95, 0.28, 0.95, clay, 0, 0, 0));
  root.add(box(0.76, 0.72, 0.76, clay, 0, 0.28, 0));
  // Sloped rain cap on 4 clay pillars
  for (const [x, z] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]] as const) {
    root.add(box(0.1, 0.26, 0.1, dark, x, 1.0, z));
  }
  root.add(box(0.92, 0.12, 0.92, dark, 0, 1.26, 0));
  root.add(box(0.6, 0.1, 0.6, clay, 0, 1.38, 0));
  // Dark flue opening + faint ember glow inside
  root.add(box(0.42, 0.04, 0.42, ash, 0, 0.98, 0));
  root.add(mesh(new THREE.BoxGeometry(0.24, 0.05, 0.24), glow(PAL.fireOrange, 1.1), 0, 1.0, 0));
  if (locked) {
    // Gold padlock marker (matches riddle-locked chimneys)
    const lock = group('padlock');
    lock.add(box(0.32, 0.28, 0.14, glow(PAL.gold, 1.3), 0, 0.48, 0.44));
    lock.add(mesh(new THREE.TorusGeometry(0.1, 0.03, 5, 10, Math.PI), mat(PAL.goldShade), 0, 0.76, 0.44));
    root.add(lock);
  }
  return root;
};

/** Wooden Kerala hanging cradle / crib for the kid's room. Pivot at base centre. */
export const keralaCradle: Factory = () => {
  const root = group('keralaCradle');
  const wood = mat(PAL.wood);
  const cloth = mat(PAL.kasavu);
  const trim = mat(PAL.gold);
  // A-frame stands
  for (const sx of [-0.62, 0.62]) {
    root.add(box(0.08, 1.1, 0.08, wood, sx, 0, -0.32));
    root.add(box(0.08, 1.1, 0.08, wood, sx, 0, 0.32));
    root.add(box(0.1, 0.08, 0.74, wood, sx, 0, 0));
  }
  // Top bar
  root.add(box(1.36, 0.08, 0.08, wood, 0, 1.06, 0));
  // Suspended basket + kasavu blanket
  root.add(box(0.92, 0.28, 0.52, cloth, 0, 0.38, 0));
  root.add(box(0.96, 0.05, 0.56, trim, 0, 0.63, 0));
  return root;
};

/** Small Kerala living-room Christmas tree + crib (pulkoodu) scene. Pivot at base centre. */
export const keralaNativity: Factory = () => {
  const root = group('keralaNativity');
  const wood = mat(PAL.woodDark);
  const hay = mat(PAL.goldShade);
  const pine = mat(PAL.pine);
  // Small thatched crib hut
  root.add(box(0.9, 0.1, 0.7, hay, -0.35, 0, 0));
  for (const [x, z] of [[-0.72, -0.28], [0.02, -0.28], [-0.72, 0.28], [0.02, 0.28]] as const) {
    root.add(box(0.06, 0.55, 0.06, wood, x, 0.1, z));
  }
  root.add(box(0.98, 0.14, 0.82, hay, -0.35, 0.64, 0));
  root.add(mesh(new THREE.SphereGeometry(0.09, 6, 4), glow(PAL.amber, 1.5), -0.35, 0.42, 0));
  // Small potted Christmas tree beside it
  root.add(box(0.26, 0.22, 0.26, mat(PAL.laterite), 0.45, 0, 0.05));
  root.add(mesh(new THREE.ConeGeometry(0.42, 0.65, 6), pine, 0.45, 0.52, 0.05));
  root.add(mesh(new THREE.ConeGeometry(0.3, 0.52, 6), mat(PAL.pineMid), 0.45, 0.9, 0.05));
  root.add(mesh(new THREE.OctahedronGeometry(0.1), glow(PAL.gold, 1.6), 0.45, 1.24, 0.05));
  return root;
};

/** Classic wooden Kerala easy chair (charu kasera) for Grandpa. Pivot at base centre. */
export const easyChair: Factory = () => {
  const root = group('easyChair');
  const wood = mat(PAL.wood);
  const weave = mat(PAL.kraft);
  // Side frames + reclined armrests
  for (const sx of [-0.42, 0.42]) {
    root.add(box(0.07, 0.52, 0.07, wood, sx, 0, 0.35));
    root.add(box(0.07, 0.88, 0.07, wood, sx, 0, -0.4));
    const arm = box(0.1, 0.07, 0.9, wood, sx, 0.5, 0);
    arm.rotation.x = 0.14;
    root.add(arm);
  }
  // Seat + reclined cane back
  root.add(box(0.78, 0.06, 0.68, weave, 0, 0.32, 0.05));
  const back = box(0.78, 0.82, 0.06, weave, 0, 0.72, -0.32);
  back.rotation.x = -0.38;
  root.add(back);
  return root;
};

/** Small wooden ferry jetty deck on stilts. Pivot at base centre. */
export const ferryJetty: Factory = () => {
  const root = group('ferryJetty');
  const wood = mat(PAL.wood);
  const dark = mat(PAL.woodDark);
  for (const [x, z] of [[-0.65, -0.55], [0.65, -0.55], [-0.65, 0.55], [0.65, 0.55]] as const) {
    root.add(box(0.14, 0.46, 0.14, dark, x, 0, z));
  }
  for (let i = 0; i < 5; i++) {
    root.add(box(1.5, 0.08, 0.24, i % 2 ? wood : dark, 0, 0.42, -0.52 + i * 0.26));
  }
  // Mooring bollard + warm jetty lamp
  root.add(box(0.16, 0.55, 0.16, dark, 0.62, 0.46, 0.52));
  root.add(mesh(new THREE.SphereGeometry(0.11, 6, 4), glow(PAL.gold, 1.5), -0.62, 1.24, 0.52));
  root.add(box(0.08, 0.72, 0.08, dark, -0.62, 0.46, 0.52));
  return root;
};
