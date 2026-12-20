import * as THREE from 'three';
import { PAL, box, cyl, glow, group, mat, mesh, pStr } from './kit';
import { canvasTexture, fitText, hex, TYPEWRITER } from './b_text';
import type { Factory } from '../../core/assets/registry';

export const gastBarrier: Factory = () => {
  const root = group('gastBarrier');
  const dark = mat(PAL.gastDark);
  const ink = mat(PAL.ink);
  root.add(box(2, 0.5, 0.08, mat(PAL.gastYellow), 0, 0.6, 0));
  // diagonal black stripes as separate thin boxes (front, +Z)
  for (let i = 0; i < 5; i++) {
    const s = box(0.14, 0.62, 0.02, ink, -0.8 + i * 0.4, 0.54, 0.05);
    s.rotation.z = 0.6;
    s.scale.y = 0.8;
    root.add(s);
  }
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg = box(0.07, 1.0, 0.07, dark);
      leg.position.set(s * 0.85, 0.5, z * 0.22);
      leg.rotation.x = -z * 0.22;
      root.add(leg);
    }
    root.add(box(0.1, 0.9, 0.08, dark, s * 0.95, 0.15, 0));
  }
  const beacon = box(0.18, 0.14, 0.18, glow(PAL.dangerCyan, 2), 0, 0.95);
  beacon.name = 'beacon';
  root.add(beacon);
  root.add(box(0.24, 0.05, 0.24, dark, 0, 0.9));
  return root;
};

function signBoard(text: string, w: number, h: number, d: number): THREE.Mesh {
  const tex = canvasTexture(`sign:${text}`, 512, 256, (ctx, cw, ch) => {
    ctx.fillStyle = hex(PAL.gastYellow);
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = hex(PAL.ink);
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, cw - 20, ch - 20);
    ctx.fillStyle = hex(PAL.ink);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = text.split(' ');
    const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [text];
    const px = Math.min(...lines.map((l) => fitText(ctx, l, cw - 70, 64)));
    ctx.font = `${px}px ${TYPEWRITER}`;
    lines.forEach((l, i) => ctx.fillText(l, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * px * 1.15));
  });
  const face = tex ? new THREE.MeshLambertMaterial({ map: tex }) : mat(PAL.gastYellow);
  const edge = mat(PAL.gastYellowShade);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [edge, edge, edge, edge, face, edge]);
  m.castShadow = true;
  return m;
}

export const gastSign: Factory = (p) => {
  const text = pStr(p, 'text', 'G.A.S.T. CHECKPOINT');
  const kind = pStr(p, 'kind', 'post');
  const root = group('gastSign');
  if (kind === 'wall') {
    const b = signBoard(text, 1.4, 0.7, 0.06);
    b.position.set(0, 0.35, 0.03);
    root.add(b);
  } else {
    root.add(cyl(0.05, 0.06, 1.9, mat(PAL.gastDark), 6));
    const b = signBoard(text, 1.3, 0.65, 0.06);
    b.position.set(0, 1.55, 0.06);
    root.add(b);
    root.add(box(0.2, 0.08, 0.2, mat(PAL.gastDark), 0, 0));
  }
  return root;
};

export const elfPen: Factory = () => {
  const root = group('elfPen');
  const wood = mat(PAL.wood);
  const tape = mat(PAL.gastYellow);
  const S = 1.5;
  for (const [x, z] of [[-S, -S], [S, -S], [S, S], [-S, S]] as [number, number][]) root.add(box(0.12, 1, 0.12, wood, x, 0, z));
  for (const y of [0.35, 0.75]) {
    root.add(box(2 * S, 0.06, 0.05, wood, 0, y, -S));
    root.add(box(2 * S, 0.06, 0.05, wood, 0, y, S));
    root.add(box(0.05, 0.06, 2 * S, wood, -S, y, 0));
    root.add(box(0.05, 0.06, 2 * S, wood, S, y, 0));
  }
  for (const [x, z, ry] of [[0, S + 0.04, 0], [0, -S - 0.04, 0], [S + 0.04, 0, Math.PI / 2], [-S - 0.04, 0, Math.PI / 2]] as [number, number, number][]) {
    const t = box(2 * S, 0.14, 0.015, tape, x, 0.5, z);
    t.rotation.y = ry;
    root.add(t);
    const stripe = mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), mat(PAL.ink), x, 0.57, z);
    stripe.rotation.y = ry;
    root.add(stripe);
  }
  root.add(box(2 * S, 0.04, 2 * S, mat(PAL.woodDark), 0, 0));
  return root;
};
