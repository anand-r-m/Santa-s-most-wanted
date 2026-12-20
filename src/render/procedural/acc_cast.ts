/** Enemy / NPC accessories (STYLE.md §6). Sized for ~1.4 m chibi characters; placed via assets.json attach. */
import * as THREE from 'three';
import type { FactoryMap } from '../../core/assets/registry';
import { PAL, ball, box, cone, cyl, glow, group, mat, mesh, pColor, pNum } from './kit';

const S = (p: Record<string, unknown>) => pNum(p, 'size', 1);

function sunglasses(p: Record<string, unknown>) {
  const s = S(p);
  const lens = mat(PAL.nightNavy);
  const g = group('acc_sunglasses',
    box(0.14 * s, 0.07 * s, 0.02 * s, lens, -0.085 * s, 0, 0),
    box(0.14 * s, 0.07 * s, 0.02 * s, lens, 0.085 * s, 0, 0),
    box(0.05 * s, 0.02 * s, 0.02 * s, lens, 0, 0.035 * s, 0),
    box(0.04 * s, 0.015 * s, 0.025 * s, glow(PAL.dangerCyan, 1.2), -0.11 * s, 0.03 * s, 0.005 * s),
  );
  return g;
}

function clipboard(p: Record<string, unknown>) {
  const s = S(p);
  return group('acc_clipboard',
    box(0.22 * s, 0.3 * s, 0.02 * s, mat(PAL.workshop), 0, 0, 0),
    box(0.18 * s, 0.24 * s, 0.01 * s, mat(PAL.paper), 0, 0.02 * s, 0.015 * s),
    box(0.08 * s, 0.04 * s, 0.03 * s, mat(PAL.metal), 0, 0.28 * s, 0.01 * s),
  );
}

function lanyard(p: Record<string, unknown>) {
  const s = S(p);
  const strap = mat(PAL.gastYellow);
  const l = box(0.02 * s, 0.22 * s, 0.01 * s, strap, -0.06 * s, -0.2 * s, 0);
  l.rotation.z = -0.35;
  const r = box(0.02 * s, 0.22 * s, 0.01 * s, strap, 0.06 * s, -0.2 * s, 0);
  r.rotation.z = 0.35;
  return group('acc_lanyard', l, r,
    box(0.1 * s, 0.12 * s, 0.01 * s, mat(PAL.paper), 0, -0.34 * s, 0.01 * s),
    box(0.1 * s, 0.035 * s, 0.012 * s, strap, 0, -0.26 * s, 0.012 * s),
  );
}

function phone(p: Record<string, unknown>) {
  const s = S(p);
  return group('acc_phone',
    box(0.08 * s, 0.14 * s, 0.015 * s, mat(PAL.ink), 0, 0, 0),
    ball(0.012 * s, glow(PAL.santaRed, 2), 0, 0.12 * s, -0.01 * s, 0),
  );
}

/** Handheld ring light. Pivot = the grip; the ring floats on a short handle above it. No cone, no halo. */
function ringLight(p: Record<string, unknown>) {
  const s = S(p);
  const ring = mesh(new THREE.TorusGeometry(0.16 * s, 0.03 * s, 5, 16), glow(PAL.snow, 0.5), 0, 0.3 * s, 0);
  const handle = cyl(0.014 * s, 0.014 * s, 0.3 * s, mat(PAL.ink), 5, 0, 0.15 * s, 0);
  return group('acc_ring_light', ring, handle);
}

/** Bathrobe skirt + belt, worn around the hips. */
function bathrobe(p: Record<string, unknown>) {
  const s = S(p);
  const robe = cyl(0.2 * s, 0.27 * s, 0.4 * s, mat(pColor(p, 'color', PAL.duskBlue)), 8, 0, -0.4 * s, 0);
  return group('acc_bathrobe', robe, cyl(0.21 * s, 0.21 * s, 0.05 * s, mat(PAL.moonBlue), 8, 0, -0.03 * s, 0));
}

function tripodCam(p: Record<string, unknown>) {
  const s = S(p);
  const leg = mat(PAL.gastDark);
  const g = group('acc_tripod_cam');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const l = cyl(0.015 * s, 0.015 * s, 0.9 * s, leg, 4, Math.cos(a) * 0.15 * s, 0, Math.sin(a) * 0.15 * s);
    l.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
    g.add(l);
  }
  g.add(box(0.28 * s, 0.18 * s, 0.18 * s, leg, 0, 0.88 * s, 0));
  g.add(cyl(0.06 * s, 0.06 * s, 0.06 * s, glow(PAL.holly, 1.6), 8, 0, 0.94 * s, 0.09 * s).rotateX(Math.PI / 2));
  g.add(ball(0.02 * s, glow(PAL.santaRed, 2), 0.1 * s, 1.04 * s, 0.08 * s, 0));
  return g;
}

/** Kasavu saree: skirt drape + gold border + shoulder sash (pallu). */
function saree(p: Record<string, unknown>) {
  const s = S(p);
  const k = mat(PAL.kasavu);
  return group('acc_saree',
    cyl(0.2 * s, 0.3 * s, 0.55 * s, k, 8, 0, -0.55 * s, 0),
    cyl(0.305 * s, 0.305 * s, 0.05 * s, mat(PAL.gold), 8, 0, -0.56 * s, 0),
    (() => { const b = box(0.1 * s, 0.5 * s, 0.03 * s, mat(PAL.kasavuShade), 0.08 * s, -0.12 * s, 0.17 * s); b.rotation.z = 0.55; return b; })(),
  );
}

function shawl(p: Record<string, unknown>) {
  const s = S(p);
  const sh = mesh(new THREE.TorusGeometry(0.17 * s, 0.05 * s, 4, 10).rotateX(Math.PI / 2), mat(pColor(p, 'color', PAL.deepRed)), 0, 0, 0);
  sh.scale.set(1, 1, 0.8);
  return group('acc_shawl', sh);
}

function tiffin(p: Record<string, unknown>) {
  const s = S(p);
  const steel = mat(0xd3dae5);
  const g = group('acc_tiffin');
  for (let i = 0; i < 3; i++) g.add(cyl(0.08 * s, 0.08 * s, 0.07 * s, steel, 10, 0, i * 0.075 * s - 0.25 * s, 0));
  const handle = mesh(new THREE.TorusGeometry(0.07 * s, 0.01 * s, 4, 10, Math.PI), mat(PAL.metal), 0, -0.02 * s, 0);
  g.add(handle);
  return g;
}

function hairBun(p: Record<string, unknown>) {
  const s = S(p);
  const g = group('acc_hair_bun', ball(0.09 * s, mat(PAL.ink), 0, 0, 0, 1));
  for (let i = 0; i < 5; i++) g.add(ball(0.02 * s, mat(PAL.beard), Math.cos(i) * 0.08 * s, 0.03 * s, Math.sin(i) * 0.08 * s, 0));
  return g;
}

function roundGlasses(p: Record<string, unknown>) {
  const s = S(p);
  const frame = mat(pColor(p, 'color', PAL.gold));
  const ring = () => new THREE.TorusGeometry(0.05 * s, 0.01 * s, 4, 10);
  return group('acc_round_glasses', mesh(ring(), frame, -0.07 * s, 0, 0), mesh(ring(), frame, 0.07 * s, 0, 0), box(0.04 * s, 0.01 * s, 0.01 * s, frame));
}

function vest(p: Record<string, unknown>) {
  const s = S(p);
  return group('acc_vest',
    box(0.44 * s, 0.26 * s, 0.32 * s, mat(PAL.gastYellow), 0, -0.13 * s, 0),
    box(0.45 * s, 0.05 * s, 0.33 * s, mat(PAL.ink), 0, -0.23 * s, 0),
    box(0.06 * s, 0.27 * s, 0.33 * s, mat(PAL.ink), -0.1 * s, -0.13 * s, 0),
    box(0.06 * s, 0.27 * s, 0.33 * s, mat(PAL.ink), 0.1 * s, -0.13 * s, 0),
  );
}

function netLauncher(p: Record<string, unknown>) {
  const s = S(p);
  const dark = mat(PAL.gastDark);
  const g = group('acc_net_launcher', box(0.12 * s, 0.12 * s, 0.5 * s, dark, 0, 0, 0.1 * s));
  const drum = cyl(0.11 * s, 0.11 * s, 0.1 * s, mat(PAL.paper), 10, 0, 0, 0);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0, 0.06 * s, 0.4 * s);
  g.add(drum);
  return g;
}

function helmet(p: Record<string, unknown>) {
  const s = S(p);
  const dome = mesh(new THREE.SphereGeometry(0.25 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(PAL.gastDark), 0, 0, 0);
  return group('acc_helmet', dome, cyl(0.252 * s, 0.252 * s, 0.05 * s, mat(PAL.gastYellow), 10, 0, 0, 0), box(0.3 * s, 0.07 * s, 0.05 * s, mat(PAL.nightNavy), 0, -0.08 * s, 0.22 * s));
}

function nightcap(p: Record<string, unknown>) {
  const s = S(p);
  const c = cone(0.2 * s, 0.4 * s, mat(PAL.snow), 8, 0, 0, 0);
  c.rotation.z = -0.5;
  return group('acc_nightcap', c, ball(0.05 * s, mat(PAL.gold), 0.2 * s, 0.32 * s, 0, 0));
}

function teddy(p: Record<string, unknown>) {
  const s = S(p);
  const fur = mat(PAL.workshop);
  return group('acc_teddy', ball(0.1 * s, fur, 0, 0.1 * s, 0), ball(0.07 * s, fur, 0, 0.24 * s, 0), ball(0.03 * s, fur, -0.05 * s, 0.3 * s, 0, 0), ball(0.03 * s, fur, 0.05 * s, 0.3 * s, 0, 0));
}

function curlers(p: Record<string, unknown>) {
  const s = S(p);
  const g = group('acc_curlers');
  for (let i = 0; i < 4; i++) g.add(cyl(0.035 * s, 0.035 * s, 0.09 * s, mat(PAL.gold), 6, (i - 1.5) * 0.09 * s, 0, 0).rotateZ(Math.PI / 2));
  return g;
}

function flashlight(p: Record<string, unknown>) {
  const s = S(p);
  const body = cyl(0.03 * s, 0.03 * s, 0.18 * s, mat(PAL.gastGrey), 6, 0, 0, 0);
  body.rotation.x = Math.PI / 2;
  return group('acc_flashlight', body, ball(0.035 * s, glow(PAL.snow, 2), 0, 0, 0.1 * s, 0));
}

function elfHat(p: Record<string, unknown>) {
  const s = S(p);
  const c = cone(0.2 * s, 0.45 * s, mat(PAL.holly), 8, 0, 0.03 * s, 0);
  c.rotation.x = -0.5;
  return group('acc_elf_hat', c, cyl(0.21 * s, 0.21 * s, 0.06 * s, mat(PAL.beard), 8), ball(0.05 * s, mat(PAL.gold), 0, 0.4 * s, -0.22 * s, 0));
}

function mundu(p: Record<string, unknown>) {
  const s = S(p);
  return group('acc_mundu', cyl(0.2 * s, 0.24 * s, 0.5 * s, mat(PAL.beard), 8, 0, -0.5 * s, 0), cyl(0.245 * s, 0.245 * s, 0.04 * s, mat(PAL.gold), 8, 0, -0.5 * s, 0));
}

/** Pivot = the grip hand: shaft runs well below it to the floor, crook on top. */
function walkingStick(p: Record<string, unknown>) {
  const s = S(p);
  return group('acc_walking_stick',
    cyl(0.02 * s, 0.02 * s, 0.57 * s, mat(PAL.wood), 5, 0, 0.065 * s, 0),
    ball(0.045 * s, mat(PAL.woodDark), 0, 0.37 * s, 0, 0),
  );
}

function moustache(p: Record<string, unknown>) {
  const s = S(p);
  const w = mat(PAL.beard);
  const l = box(0.12 * s, 0.05 * s, 0.06 * s, w, -0.06 * s, 0, 0);
  l.rotation.z = 0.25;
  const r = box(0.12 * s, 0.05 * s, 0.06 * s, w, 0.06 * s, 0, 0);
  r.rotation.z = -0.25;
  return group('acc_moustache', l, r);
}

/** Striped pyjama leg (hangs down from the leg bone). */
function pjLeg(p: Record<string, unknown>) {
  const s = S(p);
  const g = group('acc_pj_leg');
  for (let i = 0; i < 6; i++) g.add(cyl(0.165 * s, 0.165 * s, 0.06 * s, mat(i % 2 ? PAL.paper : PAL.moonBlue), 8, 0, -0.03 * s - i * 0.06 * s, 0));
  return g;
}

export const CAST_ACC: FactoryMap = {
  acc_sunglasses: sunglasses, acc_clipboard: clipboard, acc_lanyard: lanyard,
  acc_phone: phone, acc_ring_light: ringLight,
  acc_bathrobe: bathrobe, acc_tripod_cam: tripodCam,
  acc_saree: saree, acc_shawl: shawl, acc_tiffin: tiffin, acc_hair_bun: hairBun, acc_round_glasses: roundGlasses,
  acc_vest: vest, acc_net_launcher: netLauncher, acc_helmet: helmet,
  acc_nightcap: nightcap, acc_teddy: teddy, acc_curlers: curlers, acc_flashlight: flashlight,
  acc_elf_hat: elfHat, acc_mundu: mundu, acc_walking_stick: walkingStick, acc_moustache: moustache, acc_pj_leg: pjLeg,
};
