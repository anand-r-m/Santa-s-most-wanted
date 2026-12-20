import * as THREE from 'three';
import type { Grid } from '../world/grid';

/** Debug: solid tiles as translucent red quads + faint tile lines. */
export function gridOverlay(grid: Grid): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 'debug:grid';
  const solids: number[] = [];
  for (let z = 0; z < grid.h; z++) for (let x = 0; x < grid.w; x++) if (grid.isSolid(x, z)) solids.push(x, z);
  const n = solids.length / 2;
  if (n) {
    const im = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.35, depthWrite: false }),
      n,
    );
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) im.setMatrixAt(i, m.makeTranslation(solids[i * 2]! + 0.5, 0.06, solids[i * 2 + 1]! + 0.5));
    im.renderOrder = 10;
    g.add(im);
  }
  const pts: number[] = [];
  for (let x = 0; x <= grid.w; x++) pts.push(x, 0.05, 0, x, 0.05, grid.h);
  for (let z = 0; z <= grid.h; z++) pts.push(0, 0.05, z, grid.w, 0.05, z);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9ff3ff, transparent: true, opacity: 0.25 })));
  return g;
}
