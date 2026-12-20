import * as THREE from 'three';
import { PAL, animate, box, cone, cyl, glow, group, mat, mesh, pColor, pStr } from './kit';
import { canvasTexture, fitText, hex } from './b_text';
import type { Factory } from '../../core/assets/registry';

export const neonSign: Factory = (p) => {
  const text = pStr(p, 'text', 'NAUGHTY OR NICE? NOODLES');
  const col = pColor(p, 'color', PAL.neonPink);
  const root = group('neonSign');
  root.add(box(2.4, 1.0, 0.1, mat(PAL.nightNavy), 0, 0.6));
  root.add(box(0.1, 0.6, 0.1, mat(PAL.gastDark), -0.8, 0));
  root.add(box(0.1, 0.6, 0.1, mat(PAL.gastDark), 0.8, 0));
  const tex = canvasTexture(`neon:${text}:${col}`, 512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = hex(PAL.nightNavy);
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = hex(col);
    ctx.shadowColor = hex(col);
    ctx.shadowBlur = 18;
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = hex(col);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = text.split(' ');
    const half = Math.ceil(words.length / 2);
    const lines = words.length > 2 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [text];
    const px = Math.min(...lines.map((l) => fitText(ctx, l, w - 80, 64, 'sans-serif')));
    ctx.font = `bold ${px}px sans-serif`;
    lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * px * 1.2));
  });
  let face: THREE.Material;
  if (tex) {
    face = new THREE.MeshBasicMaterial({ map: tex });
  } else {
    face = glow(col, 1.6);
  }
  const panel = mesh(new THREE.PlaneGeometry(2.2, 0.85), face, 0, 0.6, 0.06);
  panel.castShadow = false;
  root.add(panel);
  root.add(box(2.3, 0.05, 0.04, glow(col, 1.6), 0, 1.08, 0.07));
  root.add(box(2.3, 0.05, 0.04, glow(col, 1.6), 0, 0.17, 0.07));
  animate(root, (_dt, t) => { panel.visible = Math.sin(t * 20) > -0.97 || Math.sin(t * 0.7) < 0.9; });
  return root;
};

export const waterTower: Factory = () => {
  const root = group('waterTower');
  const metal = mat(PAL.gastDark);
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]] as [number, number][]) {
    const leg = box(0.1, 1.5, 0.1, metal);
    leg.position.set(x * 0.9, 0.75, z * 0.9);
    leg.rotation.set(z * 0.1, 0, -x * 0.1);
    root.add(leg);
  }
  root.add(box(1.5, 0.1, 1.5, metal, 0, 1.45));
  root.add(cyl(0.8, 0.8, 1.1, mat(PAL.wood), 10, 0, 1.55));
  for (const y of [1.65, 2.2]) root.add(cyl(0.83, 0.83, 0.08, mat(PAL.woodDark), 10, 0, y));
  root.add(cone(0.95, 0.6, mat(PAL.gastGrey), 10, 0, 2.65));
  root.add(cyl(0.04, 0.04, 0.25, metal, 6, 0, 3.1 - 0.15));
  return root;
};

export const candyCaneTower: Factory = () => {
  const root = group('candyCaneTower');
  const red = mat(PAL.santaRed), white = mat(PAL.beard);
  const r = 0.35, R = 0.6;
  root.add(cyl(0.9, 1.0, 0.3, mat(PAL.gastGrey), 10));
  const n = 10, h = 0.5;
  for (let i = 0; i < n; i++) root.add(cyl(r, r, h, i % 2 ? white : red, 10, 0, 0.3 + i * h));
  const top = 0.3 + n * h;
  root.add(mesh(new THREE.TorusGeometry(R, r, 6, 10, Math.PI), red, R, top, 0));
  root.add(cyl(r, r, 0.4, white, 10, 2 * R, top - 0.4));
  // G.A.S.T. banner on a pole beside the shaft
  root.add(cyl(0.03, 0.03, 2.4, mat(PAL.gastDark), 5, -0.6, 0.3));
  root.add(box(0.75, 1.3, 0.05, mat(PAL.gastYellow), -0.6, 1.0, 0.08));
  root.add(box(0.5, 0.1, 0.06, mat(PAL.ink), -0.6, 1.9, 0.08));
  const cam = box(0.22, 0.18, 0.3, glow(PAL.dangerCyan, 1.8), 2 * R, top - 0.55, 0.1);
  cam.name = 'camera';
  root.add(cam);
  return root;
};
