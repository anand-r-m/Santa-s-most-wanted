import * as THREE from 'three';
import { Grid } from '../world/grid';
import type { ArenaTheme } from '../systems/duel/duelConfig';

/** Walkable circle on a square grid (tiles whose centre is outside the radius are solid). Santa's collision uses it. */
export function arenaGrid(size: number, radius: number): Grid {
  const g = new Grid(size, size);
  const c = size / 2;
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (Math.hypot(x + 0.5 - c, z + 0.5 - c) > radius) g.setSolid(x, z);
  return g;
}

/** Deterministic 0..1 from an index (stable villager placement). */
function hash(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * The duel arena: a snowy disc with a painted ring, lanterns on posts joined by string lights, and dark villager
 * silhouettes watching from outside the ring. Built from primitives (no art dependency); dispose with disposeObject.
 */
export function buildArena(theme: ArenaTheme, radius: number, cx: number, cz: number, glowMax: number): THREE.Group {
  const root = new THREE.Group();
  root.name = 'duel-arena';
  root.position.set(cx, 0, cz);
  const std = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });

  const outer = new THREE.Mesh(new THREE.CircleGeometry(radius + 10, 48).rotateX(-Math.PI / 2), std(new THREE.Color(theme.ground).multiplyScalar(0.8)));
  outer.position.y = -0.02;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(radius + 0.4, 56).rotateX(-Math.PI / 2), std(theme.ground));
  ground.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.12, radius + 0.1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: theme.ring }));
  ring.position.y = 0.03;
  root.add(outer, ground, ring);

  // Lanterns on posts, string lights between them.
  const post = new THREE.CylinderGeometry(0.07, 0.09, 2.4, 6);
  const postMat = std(0x2b2b33);
  const bulbGeo = new THREE.SphereGeometry(0.2, 8, 6);
  const glow = Math.min(1, glowMax);
  const bulbMat = new THREE.MeshStandardMaterial({ color: theme.lanternColor, emissive: theme.lanternColor, emissiveIntensity: glow * 1.6 });
  const n = theme.lanterns;
  const posts: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * (radius + 0.9), z = Math.sin(a) * (radius + 0.9);
    const p = new THREE.Mesh(post, postMat);
    p.position.set(x, 1.2, z);
    const b = new THREE.Mesh(bulbGeo, bulbMat);
    b.position.set(x, 2.55, z);
    root.add(p, b);
    posts.push(new THREE.Vector3(x, 2.4, z));
  }
  if (theme.stringLights && n > 1) {
    const per = 6;
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), n * per);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    const palette = ['#FFB547', '#F2C94C', '#E0468C', '#6FD3F5'];
    let k = 0;
    for (let i = 0; i < n; i++) {
      const a = posts[i]!, b = posts[(i + 1) % n]!;
      for (let j = 0; j < per; j++) {
        const f = (j + 0.5) / per;
        m.makeTranslation(a.x + (b.x - a.x) * f, a.y - Math.sin(f * Math.PI) * 0.5, a.z + (b.z - a.z) * f);
        dots.setMatrixAt(k, m);
        dots.setColorAt(k, col.set(palette[(i + j) % palette.length]!));
        k++;
      }
    }
    root.add(dots);
  }

  // Villager silhouettes (dark, with a few hats), looking in.
  const body = new THREE.CapsuleGeometry(0.28, 0.7, 3, 8);
  const head = new THREE.SphereGeometry(0.2, 8, 6);
  const hat = new THREE.ConeGeometry(0.22, 0.4, 6);
  const dark = std(0x141a33, { roughness: 0.9 });
  for (let i = 0; i < theme.villagers; i++) {
    const a = (i + hash(i) * 0.8) / theme.villagers * Math.PI * 2;
    const d = radius + 2.2 + hash(i + 40) * 1.6;
    const s = 0.85 + hash(i + 80) * 0.4;
    const g = new THREE.Group();
    const bo = new THREE.Mesh(body, dark);
    bo.position.y = 0.75;
    const he = new THREE.Mesh(head, dark);
    he.position.y = 1.55;
    g.add(bo, he);
    if (hash(i + 120) > 0.55) {
      const ha = new THREE.Mesh(hat, dark);
      ha.position.y = 1.9;
      g.add(ha);
    }
    g.scale.setScalar(s);
    g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    g.rotation.y = -a - Math.PI / 2;
    root.add(g);
  }
  if (theme.name === 'City Rooftop') {
    // Water tower silhouette behind the arena.
    const wt = new THREE.Group();
    const legMat = std(0x2a2f42);
    for (const [lx, lz] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]] as const) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), legMat);
      leg.position.set(lx, 1.1, lz);
      wt.add(leg);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.5, 10), std(0x7a4a2c));
    tank.position.y = 2.95;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.8, 10), std(0x5b6272));
    cap.position.y = 4.1;
    wt.add(tank, cap);
    wt.position.set(-radius - 2.6, 0, -radius - 1.2);
    root.add(wt);

    // Neon accent signs flanking the rooftop arena.
    for (const [sx, sz, col, ry] of [
      [radius + 2.2, -radius * 0.6, 0xff4fa3, -0.6],
      [-radius * 0.4, -radius - 2.4, 0x3fd0d4, 0.2],
      [radius * 0.6, -radius - 2.0, 0x8a5cff, -0.3],
    ] as const) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.9, 0.14),
        new THREE.MeshBasicMaterial({ color: col }),
      );
      sign.position.set(sx, 2.2, sz);
      sign.rotation.y = ry;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 0.12), std(0x0f1630));
      frame.position.set(sx, 2.2, sz - 0.06);
      frame.rotation.y = ry;
      root.add(frame, sign);
    }
  }
  if (theme.name === 'Coconut Grove') {
    // Water band at the back + moored wooden country boat (vallam).
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 4.2, 7).rotateX(-Math.PI / 2),
      std(0x0b3a3a, { roughness: 0.25 }),
    );
    water.position.set(0, -0.01, -radius - 4.2);
    root.add(water);
    const boat = new THREE.Group();
    const hullMat = std(0x5a361f);
    boat.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 3.2), hullMat));
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.5), std(0x7a4a2c));
    bow.position.set(0, 0.16, 1.7);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffb547 }));
    lantern.position.set(0, 0.5, 1.7);
    boat.add(bow, lantern);
    boat.position.set(radius * 0.65, 0.08, -radius - 2.6);
    boat.rotation.y = 1.25;
    root.add(boat);
    // Coconut palms framing the clearing.
    const trunkMat = std(0x4b3b2a);
    const frondMat = std(0x2e8b57);
    for (const [px, pz, lean] of [
      [-radius - 2.0, -radius * 0.4, 0.18],
      [-radius - 1.4, -radius * 1.1, -0.14],
      [radius + 2.1, -radius * 0.5, -0.16],
      [radius + 1.8, radius * 0.6, 0.15],
    ] as const) {
      const palm = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 4.4, 6), trunkMat);
      trunk.position.y = 2.2;
      trunk.rotation.z = lean;
      palm.add(trunk);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 1.8), frondMat);
        frond.position.set(Math.sin(a) * 0.85 - lean * 2.1, 4.25, Math.cos(a) * 0.85);
        frond.rotation.y = a;
        frond.rotation.x = 0.28;
        palm.add(frond);
      }
      palm.position.set(px, 0, pz);
      root.add(palm);
    }
  }
  return root;
}
