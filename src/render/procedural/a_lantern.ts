import * as THREE from 'three';
import type { Factory } from '../../core/assets/registry';
import { PAL, animate, ball, box, cyl, glow, group, mat, mesh, pStr } from './kit';

function starShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

const COLOURS: Record<string, [number, number]> = {
  gold: [PAL.gold, PAL.goldShade],
  magenta: [PAL.magenta, PAL.magentaShade],
  lanternCyan: [PAL.lanternCyan, PAL.palmShade],
};

/** Kerala nakshatram star lantern. Pivot = top of cord. */
export const keralaStarLantern: Factory = (p) => {
  const key = pStr(p, 'color', 'gold');
  const [lit, shade] = COLOURS[key] ?? [PAL.gold, PAL.goldShade];
  const root = group('keralaStarLantern');
  const cord = 0.3;
  const R = 0.3;
  const cy = -cord - R;
  root.add(cyl(0.012, 0.012, cord, mat(PAL.woodDark), 4, 0, -cord, 0));
  root.add(ball(0.035, mat(PAL.goldShade), 0, 0, 0, 0));
  const depth = 0.2;
  const geo = new THREE.ExtrudeGeometry(starShape(R, R * 0.45), { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  const star = new THREE.Mesh(geo, [glow(lit, 1.7), mat(shade)]);
  star.position.y = cy;
  star.castShadow = true;
  root.add(star);
  root.add(ball(0.07, glow(PAL.amber, 2), 0, cy, depth / 2 + 0.01, 0));
  root.add(ball(0.07, glow(PAL.amber, 2), 0, cy, -depth / 2 - 0.01, 0));
  const tassels: THREE.Group[] = [];
  const tipY = cy - R * Math.cos(Math.PI / 5);
  const xs = [-0.12, -0.04, 0.04, 0.12];
  xs.forEach((x, i) => {
    const g = group('anim:tassel');
    g.position.set(x, tipY - (i % 2 === 0 ? 0 : 0.0), 0);
    g.add(ball(0.03, mat(PAL.gold), 0, 0, 0, 0));
    g.add(cyl(0.025, 0.012, 0.18, mat(PAL.gold), 5, 0, -0.2, 0));
    g.add(cyl(0.012, 0.012, 0.04, mat(PAL.goldShade), 4, 0, -0.04, 0));
    root.add(g);
    tassels.push(g);
  });
  root.userData.hangHeight = -(tipY - 0.2);
  animate(root, (_dt, t) => {
    tassels.forEach((g, i) => { g.rotation.z = Math.sin(t * 2 + i * 0.9) * 0.18; g.rotation.x = Math.cos(t * 1.7 + i) * 0.08; });
  });
  return root;
};

/** Simple Kerala wooden lamp post with a hanging glow lamp. */
export const lampPostKerala: Factory = () => {
  const root = group('lampPostKerala');
  const wood = mat(PAL.wood);
  root.add(box(0.3, 0.12, 0.3, mat(PAL.lateriteShade)));
  root.add(cyl(0.07, 0.09, 2.4, wood, 6, 0, 0.12, 0));
  root.add(box(0.7, 0.08, 0.08, mat(PAL.woodDark), 0.3, 2.4, 0));
  root.add(box(0.06, 0.2, 0.06, mat(PAL.woodDark), 0.6, 2.32, 0));
  root.add(cyl(0.01, 0.01, 0.2, mat(PAL.woodDark), 4, 0.58, 2.1, 0));
  const lamp = group('anim:lamp');
  lamp.position.set(0.58, 2.1, 0);
  lamp.add(mesh(new THREE.OctahedronGeometry(0.13, 0), glow(PAL.amber, 1.8), 0, -0.1, 0));
  lamp.add(cone4());
  root.add(lamp);
  animate(root, (_dt, t) => { lamp.rotation.z = Math.sin(t * 1.3) * 0.05; });
  return root;
};

function cone4(): THREE.Mesh {
  return mesh(new THREE.ConeGeometry(0.12, 0.1, 4), mat(PAL.goldShade), 0, 0.04, 0);
}
