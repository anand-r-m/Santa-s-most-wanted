import * as THREE from 'three';
import type { Factory } from '../../core/assets/registry';
import { PAL, animate, ball, box, group, mat, mesh, pNum } from './kit';

function segment(p0: THREE.Vector3, p1: THREE.Vector3, r0: number, r1: number, m: THREE.Material): THREE.Mesh {
  const dir = p1.clone().sub(p0);
  const len = dir.length();
  const me = mesh(new THREE.CylinderGeometry(r1, r0, len, 6), m);
  me.position.copy(p0).add(p1).multiplyScalar(0.5);
  me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return me;
}

/** Drooping frond strip along +X, hinged at the origin. */
function frondGeo(L: number, w: number, droop: number): THREE.BufferGeometry {
  const n = 5;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const x = s * L;
    const y = 0.25 * L * Math.sin(s * 1.6) - droop * s * s * L;
    const hw = w * Math.sin(Math.PI * Math.min(1, s * 0.9 + 0.1)) * (1 - s * 0.4);
    pos.push(x, y, -hw, x, y, hw);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Kerala coconut palm. */
export const coconutPalm: Factory = (p) => {
  const h = Math.min(6, Math.max(4, pNum(p, 'height', 5)));
  const lean = (pNum(p, 'lean', 8) * Math.PI) / 180;
  const root = group('coconutPalm');
  const trunkM = mat(PAL.palmTrunk);
  const lateral = h * Math.sin(lean) * 1.2;
  const n = 6;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(lateral * t * t, h * t, 0)); }
  for (let i = 0; i < n; i++) root.add(segment(pts[i] as THREE.Vector3, pts[i + 1] as THREE.Vector3, 0.17 - i * 0.015, 0.17 - (i + 1) * 0.015, trunkM));
  const top = pts[n] as THREE.Vector3;
  const crown = group('anim:crown');
  crown.position.copy(top);
  const fronds: THREE.Group[] = [];
  const count = 7;
  const geoA = frondGeo(2.1, 0.32, 0.55);
  const geoB = frondGeo(1.8, 0.28, 0.7);
  for (let i = 0; i < count; i++) {
    const g = group('anim:frond');
    g.rotation.y = (i / count) * Math.PI * 2 + (i % 2) * 0.2;
    const f = mesh(i % 2 ? geoB : geoA, mat(i % 2 ? PAL.palmShade : PAL.palm, { side: THREE.DoubleSide }));
    f.rotation.z = 0.25 + (i % 3) * 0.08;
    g.add(f);
    crown.add(g);
    fronds.push(g);
  }
  crown.add(ball(0.2, mat(PAL.palmShade), 0, 0, 0, 0));
  const nutM = mat(PAL.woodDark);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    crown.add(ball(0.11, nutM, Math.cos(a) * 0.17, -0.15, Math.sin(a) * 0.17, 0));
  }
  root.add(crown);
  root.add(box(0.5, 0.1, 0.5, mat(PAL.lateriteShade), 0, 0, 0));
  animate(root, (_dt, t) => {
    fronds.forEach((g, i) => { g.rotation.x = Math.sin(t * 1.2 + i * 1.1) * 0.05; });
    crown.rotation.z = Math.sin(t * 0.6) * 0.012;
  });
  return root;
};

/** Rounded snow mound for walls and fences. */
export const snowPile: Factory = (p) => {
  const s = Math.max(0.2, pNum(p, 'size', 1));
  const root = group('snowPile');
  const snow = mat(PAL.snow);
  const sh = mat(PAL.snowShadow);
  const under = ball(0.6, sh, 0, 0.1, 0, 1);
  under.scale.set(1.2, 0.35, 0.95);
  root.add(under);
  const main = ball(0.55, snow, 0, 0.18, 0, 1);
  main.scale.set(1.05, 0.6, 0.85);
  root.add(main);
  const l1 = ball(0.3, snow, -0.5, 0.1, 0.15, 1);
  l1.scale.set(1, 0.6, 1);
  root.add(l1);
  const l2 = ball(0.25, snow, 0.5, 0.08, -0.1, 1);
  l2.scale.set(1, 0.55, 1);
  root.add(l2);
  root.scale.setScalar(s);
  return root;
};

/** Thick snow slab for roof ridges with chunky drips. */
export const snowCap: Factory = (p) => {
  const w = Math.max(0.5, pNum(p, 'w', 3));
  const d = Math.max(0.5, pNum(p, 'd', 2));
  const root = group('snowCap');
  const snow = mat(PAL.snow);
  const sh = mat(PAL.snowShadow);
  root.add(box(w + 0.4, 0.12, d + 0.4, sh, 0, 0, 0));
  root.add(box(w + 0.3, 0.14, d + 0.3, snow, 0, 0.12, 0));
  root.add(box(w + 0.1, 0.12, d + 0.1, snow, 0, 0.26, 0));
  root.add(box(w * 0.7, 0.1, d * 0.7, snow, 0, 0.38, 0));
  const nd = w > 2 ? 3 : 2;
  for (let i = 0; i < nd; i++) {
    const x = (i / (nd - 1) - 0.5) * (w - 0.2) + (i % 2) * 0.1;
    const len = 0.25 + (i % 2) * 0.12;
    root.add(box(0.14, len, 0.14, snow, x, -len + 0.03, d / 2 + 0.2 - 0.08));
    root.add(ball(0.09, snow, x, -len + 0.03, d / 2 + 0.12, 0));
  }
  return root;
};

/** Flat canal water tile with shimmering reflection quads. */
export const canalWater: Factory = (p) => {
  const w = Math.max(1, pNum(p, 'w', 8));
  const d = Math.max(1, pNum(p, 'd', 8));
  const root = group('canalWater');
  const body = mesh(new THREE.BoxGeometry(w, 0.05, d), mat(PAL.tealNight, { opacity: 0.85 }), 0, 0.025, 0);
  body.castShadow = false;
  root.add(body);
  const refl: THREE.Mesh[] = [];
  const quad = new THREE.PlaneGeometry(1, 1);
  const rm = mat(PAL.moonBlue, { opacity: 0.35, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const q = mesh(quad, rm, ((i * 0.37) % 1 - 0.5) * w * 0.7, 0.056, ((i * 0.61) % 1 - 0.5) * d * 0.7);
    q.rotation.x = -Math.PI / 2;
    q.scale.set(Math.min(w, d) * 0.3, 0.06 + i * 0.01, 1);
    q.castShadow = false;
    root.add(q);
    refl.push(q);
  }
  const base = refl.map((q) => q.position.x);
  animate(root, (_dt, t) => {
    refl.forEach((q, i) => { q.position.x = (base[i] ?? 0) + Math.sin(t * 0.8 + i * 1.7) * 0.15; q.scale.x = Math.min(w, d) * (0.26 + 0.06 * Math.sin(t * 1.3 + i)); });
  });
  return root;
};
