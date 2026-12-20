/**
 * Moonlit windows on the back walls: a 2×2 pane grid on the wall and the same grid projected along the moon's
 * direction onto the floor (pale blue patches), so the room reads warm (fire, lamps) against cool (windows).
 * Pure geometry + materials; the caller owns/disposes them through `own`.
 */
import * as THREE from 'three';
import type { RoomWindow } from '../../world/roomTemplate';
import type { InteriorConfig } from '../../systems/interiorConfig';

interface Cell { u0: number; u1: number; y0: number; y1: number }

/** 2×2 cells across a pane (u = along the wall, y = height) with a thin gap between them. */
export function paneCells(centre: number, width: number, y0: number, y1: number, gap = 0.08): Cell[] {
  const cells: Cell[] = [];
  const cw = (width - gap) / 2, ch = (y1 - y0 - gap) / 2;
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const u0 = centre - width / 2 + i * (cw + gap), z0 = y0 + j * (ch + gap);
      cells.push({ u0, u1: u0 + cw, y0: z0, y1: z0 + ch });
    }
  }
  return cells;
}

/**
 * Where a point on the wall plane at height y lands on the floor, for light travelling along `travel`
 * (pointing down). `inner` = the wall's inner face coordinate (1 for the x=0 / z=0 walls).
 */
export function floorHit(win: RoomWindow, u: number, y: number, travel: THREE.Vector3, inner = 1): { x: number; z: number } {
  const k = y / -travel.y;
  return win.wall === 'z' ? { x: u + travel.x * k, z: inner + travel.z * k } : { x: inner + travel.x * k, z: u + travel.z * k };
}

function quad(pts: [number, number, number][]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

export function buildMoonlight(root: THREE.Group, wins: RoomWindow[], cfg: InteriorConfig['moonlight'], moonDir: readonly [number, number, number], own: <T extends { dispose(): void }>(x: T) => T): void {
  if (wins.length === 0) return;
  const travel = new THREE.Vector3(...moonDir).normalize().negate();
  const pane = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(cfg.paneColor).multiplyScalar(cfg.paneGlow), side: THREE.DoubleSide }));
  const patch = own(new THREE.MeshBasicMaterial({
    color: cfg.patchColor, transparent: true, opacity: cfg.patchOpacity, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  const eps = 0.012;
  for (const w of wins) {
    for (const c of paneCells(w.at, cfg.paneWidth, cfg.paneBottom, cfg.paneTop)) {
      const onWall = (u: number, y: number): [number, number, number] => (w.wall === 'z' ? [u, y, 1 + eps] : [1 + eps, y, u]);
      const corners: [number, number][] = [[c.u0, c.y0], [c.u1, c.y0], [c.u1, c.y1], [c.u0, c.y1]];
      root.add(new THREE.Mesh(own(quad(corners.map(([u, y]) => onWall(u, y)))), pane));
      const floor = corners.map(([u, y]) => floorHit(w, u, y, travel));
      const m = new THREE.Mesh(own(quad(floor.map((p): [number, number, number] => [p.x, 0.02, p.z]))), patch);
      m.renderOrder = 1;
      root.add(m);
    }
  }
}
