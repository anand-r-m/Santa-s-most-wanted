/**
 * Rooftop visuals + jump/zipline traversal controller for Region 2 (Big City Rooftops).
 * - Visual-only streets far below with moving car lights & street lamps.
 * - Warm glowing apartment windows along building drops below each roof island.
 * - Jump-point pads and sagging string-light zipline cables.
 * - Rising vent steam particles.
 * - Debug helpers: jump graph overlay, teleport between roofs.
 */
import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import { RooftopJumpSystem } from '../../systems/rooftopJump';
import { PAL } from '../../render/procedural/kit';

interface Car {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  dir: number;
  speed: number;
  min: number;
  max: number;
}

interface SteamParticle {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  phase: number;
  speed: number;
}

export class RooftopView {
  readonly jumps: RooftopJumpSystem;
  readonly root = new THREE.Group();
  private cars: Car[] = [];
  private steam: SteamParticle[] = [];
  private padMats: THREE.MeshBasicMaterial[] = [];
  private jumpGraph: THREE.Group | null = null;
  private cleanups: (() => void)[] = [];
  private roofIdx = 0;
  private showingPrompt = false;

  constructor(private ctx: GameContext, private scene: THREE.Scene, private level: Level, private player: Player, freezeSearchlights: () => boolean, toggleFreeze: () => void, blocked: () => boolean = () => false) {
    this.root.name = 'rooftop-view';
    this.jumps = new RooftopJumpSystem(level.jumps);
    if (!level.rooftops && level.jumps.length === 0) return;

    this.buildStreets();
    this.buildBuildingDrops();
    this.buildJumpMarkers();
    this.buildStringLights();
    this.buildSteam();
    this.scene.add(this.root);

    this.cleanups.push(
      ctx.bus.on('input:interact', () => {
        if (this.jumps.busy || blocked()) return;
        const p = this.jumps.nearestPrompt(player.x, player.z);
        if (p && this.jumps.tryStart(player.x, player.z)) ctx.bus.emit('player:jumped', { kind: p.kind });
      }),
    );

    const d = ctx.debug;
    if (d) {
      this.cleanups.push(
        d.button('jump graph', () => this.toggleJumpGraph()),
        d.button('searchlights', () => toggleFreeze()),
        d.info('sl freeze', () => (freezeSearchlights() ? 'FROZEN' : 'sweeping')),
      );
      if (level.roofs.length > 0) {
        this.cleanups.push(
          d.button('next roof ▸', () => this.teleportNextRoof()),
        );
      }
    }
  }

  get busy(): boolean {
    return this.jumps.busy;
  }

  private buildStreets(): void {
    const w = this.level.grid.w;
    const h = this.level.grid.h;
    const streetY = -7.5;
    // Deep navy/asphalt plane far below the rooftops (visual only).
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 50, h + 50).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x0b0f22 }),
    );
    plane.position.set(w / 2, streetY, h / 2);
    this.root.add(plane);

    // Street lane lines along the gaps between roofs.
    const laneMat = new THREE.MeshBasicMaterial({ color: 0x1b2342 });
    for (let x = 2; x < w; x += 12) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.2, h + 30).rotateX(-Math.PI / 2), laneMat);
      strip.position.set(x, streetY + 0.04, h / 2);
      this.root.add(strip);
      this.spawnCars('z', x - 0.7, streetY + 0.15, -10, h + 10, 1);
      this.spawnCars('z', x + 0.7, streetY + 0.15, -10, h + 10, -1);
    }
    for (let z = 4; z < h; z += 13) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(w + 30, 3.2).rotateX(-Math.PI / 2), laneMat);
      strip.position.set(w / 2, streetY + 0.05, z);
      this.root.add(strip);
      this.spawnCars('x', z - 0.7, streetY + 0.15, -10, w + 10, 1);
      this.spawnCars('x', z + 0.7, streetY + 0.15, -10, w + 10, -1);
    }

    // Subtle warm sodium street lamps far below.
    const lampGeo = new THREE.SphereGeometry(0.18, 6, 4);
    const lampMat = new THREE.MeshBasicMaterial({ color: PAL.sodium });
    for (let x = 2; x < w; x += 12) {
      for (let z = 0; z < h; z += 8) {
        const l = new THREE.Mesh(lampGeo, lampMat);
        l.position.set(x - 1.9, streetY + 0.9, z);
        this.root.add(l);
      }
    }
  }

  private spawnCars(axis: 'x' | 'z', lane: number, y: number, min: number, max: number, dir: number): void {
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0x161b33 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff0c2 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xd6342e });
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 1.3), bodyMat);
      const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.08), headMat);
      h1.position.set(-0.18, 0.02, 0.66);
      const h2 = h1.clone();
      h2.position.x = 0.18;
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.08), tailMat);
      t1.position.set(-0.18, 0.02, -0.66);
      const t2 = t1.clone();
      t2.position.x = 0.18;
      g.add(body, h1, h2, t1, t2);
      if (axis === 'x') g.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      else g.rotation.y = dir > 0 ? 0 : Math.PI;
      const pos = min + ((i + 0.35) / 2) * (max - min);
      g.position.set(axis === 'x' ? pos : lane, y, axis === 'z' ? pos : lane);
      this.root.add(g);
      this.cars.push({ mesh: g, axis, dir, speed: 3.4 + (i % 3) * 1.1, min, max });
    }
  }

  private buildBuildingDrops(): void {
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x262c45, flatShading: true });
    const winMat = new THREE.MeshBasicMaterial({ color: PAL.amber });
    const winGeo = new THREE.PlaneGeometry(0.55, 0.7);
    const dropH = 7.6;
    for (const r of this.level.roofs) {
      const [x, z, w, h] = r.tiles;
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, dropH, h), wallMat);
      block.position.set(x + w / 2, -dropH / 2 - 0.18, z + h / 2);
      this.root.add(block);
      // Warm apartment windows on the two camera-facing facades (+z and +x).
      for (let i = 1; i < w - 0.5; i += 2) {
        for (let row = 0; row < 2; row++) {
          if ((i + row + x) % 3 === 0) continue;
          const pane = new THREE.Mesh(winGeo, winMat);
          pane.position.set(x + i + 0.3, -1.5 - row * 2.2, z + h + 0.03);
          this.root.add(pane);
        }
      }
      for (let j = 1; j < h - 0.5; j += 2) {
        for (let row = 0; row < 2; row++) {
          if ((j + row + z) % 3 === 0) continue;
          const pane = new THREE.Mesh(winGeo, winMat);
          pane.rotation.y = Math.PI / 2;
          pane.position.set(x + w + 0.03, -1.5 - row * 2.2, z + j + 0.3);
          this.root.add(pane);
        }
      }
    }
  }

  private buildJumpMarkers(): void {
    const padGeo = new THREE.RingGeometry(0.32, 0.48, 16).rotateX(-Math.PI / 2);
    const bulbGeo = new THREE.SphereGeometry(0.075, 6, 4);
    for (const j of this.level.jumps) {
      const col = j.kind === 'zipline' ? PAL.neonPink : PAL.gold;
      const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      this.padMats.push(m);
      const pts: [number, number][] = j.oneWay ? [j.from] : [j.from, j.to];
      for (const [tx, tz] of pts) {
        const ring = new THREE.Mesh(padGeo, m);
        ring.position.set(tx + 0.5, 0.06, tz + 0.5);
        this.root.add(ring);
      }
      if (j.kind === 'zipline') {
        const a = new THREE.Vector3(j.from[0] + 0.5, 2.3, j.from[1] + 0.5);
        const b = new THREE.Vector3(j.to[0] + 0.5, 2.3, j.to[1] + 0.5);
        // Posts
        const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.3, 6);
        const postMat = new THREE.MeshLambertMaterial({ color: PAL.gastDark });
        for (const pt of [a, b]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(pt.x, 1.15, pt.z);
          this.root.add(post);
        }
        // Sagging cable + string-light bulbs
        const curve = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, -0.65, 0)), b);
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(curve.getPoints(16)),
          new THREE.LineBasicMaterial({ color: PAL.paper }),
        );
        this.root.add(line);
        const bulbs = 7;
        for (let i = 1; i < bulbs; i++) {
          const p = curve.getPoint(i / bulbs);
          const bulb = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? PAL.amber : PAL.neonPink }));
          bulb.position.copy(p);
          this.root.add(bulb);
        }
      }
    }
  }

  private buildStringLights(): void {
    const bulbGeo = new THREE.SphereGeometry(0.065, 6, 4);
    const palette = [PAL.amber, PAL.gold, PAL.neonPink, PAL.lanternCyan];
    for (const [p1, p2] of this.level.stringLights) {
      const a = new THREE.Vector3(p1[0] + 0.5, 2.5, p1[1] + 0.5);
      const b = new THREE.Vector3(p2[0] + 0.5, 2.5, p2[1] + 0.5);
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, -0.5, 0));
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(12)),
        new THREE.LineBasicMaterial({ color: 0x3b415a }),
      );
      this.root.add(line);
      const n = 6;
      for (let i = 1; i < n; i++) {
        const bulb = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: palette[i % palette.length]! }));
        bulb.position.copy(curve.getPoint(i / n));
        this.root.add(bulb);
      }
    }
  }

  private buildSteam(): void {
    const geo = new THREE.SphereGeometry(0.22, 6, 5);
    for (let i = 0; i < this.level.steam.length; i++) {
      const [x, z] = this.level.steam[i]!;
      for (let k = 0; k < 3; k++) {
        const mat = new THREE.MeshBasicMaterial({ color: PAL.snow, transparent: true, opacity: 0.25, depthWrite: false });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x + 0.5, 0.6, z + 0.5);
        this.root.add(m);
        this.steam.push({ mesh: m, baseX: x + 0.5, baseZ: z + 0.5, phase: (i * 0.7 + k * 0.33) % 1, speed: 0.22 + (k % 2) * 0.08 });
      }
    }
  }

  private toggleJumpGraph(): void {
    if (this.jumpGraph) {
      this.root.remove(this.jumpGraph);
      this.jumpGraph = null;
      return;
    }
    const g = new THREE.Group();
    const dotGeo = new THREE.SphereGeometry(0.24, 8, 6);
    for (const j of this.level.jumps) {
      const col = j.kind === 'zipline' ? 0xff4fa3 : 0xf2c94c;
      const a = new THREE.Vector3(j.from[0] + 0.5, 0.55, j.from[1] + 0.5);
      const b = new THREE.Vector3(j.to[0] + 0.5, 0.55, j.to[1] + 0.5);
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, j.arcHeight, 0));
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(18)), new THREE.LineBasicMaterial({ color: col })));
      for (const p of [a, b]) {
        const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: col }));
        d.position.copy(p);
        g.add(d);
      }
    }
    this.jumpGraph = g;
    this.root.add(g);
  }

  private teleportNextRoof(): void {
    if (this.level.roofs.length === 0) return;
    this.roofIdx = (this.roofIdx + 1) % this.level.roofs.length;
    const r = this.level.roofs[this.roofIdx]!;
    const [x, z, w, h] = r.tiles;
    const cx = x + Math.floor(w / 2);
    const cz = z + Math.floor(h / 2);
    // Find nearest walkable tile inside this roof.
    for (let rad = 0; rad <= Math.max(w, h); rad++) {
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const tx = cx + dx, tz = cz + dz;
          if (!this.level.grid.isSolid(tx, tz)) {
            this.player.motion.x = tx + 0.5;
            this.player.motion.z = tz + 0.5;
            this.player.root.position.set(tx + 0.5, 0, tz + 0.5);
            return;
          }
        }
      }
    }
  }

  update(dt: number, t: number, blockPrompt: boolean): void {
    // Animate moving cars below.
    for (const c of this.cars) {
      const p = c.axis === 'x' ? c.mesh.position.x + c.dir * c.speed * dt : c.mesh.position.z + c.dir * c.speed * dt;
      let np = p;
      if (np > c.max) np = c.min;
      if (np < c.min) np = c.max;
      if (c.axis === 'x') c.mesh.position.x = np;
      else c.mesh.position.z = np;
    }

    // Pulse jump pads.
    const pulse = 0.55 + Math.sin(t * 4) * 0.3;
    for (const m of this.padMats) m.opacity = pulse;

    // Rise steam from vents.
    for (const s of this.steam) {
      s.phase = (s.phase + s.speed * dt) % 1;
      s.mesh.position.set(s.baseX + Math.sin(t * 1.4 + s.phase * 6) * 0.12, 0.55 + s.phase * 2.1, s.baseZ);
      const sc = 0.6 + s.phase * 1.4;
      s.mesh.scale.setScalar(sc);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - s.phase) * 0.28;
    }

    // Advance active jump/zipline (uninterruptible).
    const wasBusy = this.jumps.busy;
    const step = this.jumps.update(dt);
    if (wasBusy && !this.jumps.busy) this.ctx.bus.emit('player:landed', { x: this.player.x, z: this.player.z });
    if (step) {
      this.player.motion.x = step.x;
      this.player.motion.z = step.z;
      this.player.motion.facing = step.facing;
      this.player.root.position.set(step.x, step.y, step.z);
      this.player.root.rotation.y = step.facing;
      if (step.noise) this.ctx.bus.emit('noise:emitted', step.noise);
      if (this.showingPrompt) {
        // No "[E] Jump" prompt / touch USE button while airborne (BUGS.md B12).
        this.showingPrompt = false;
        this.ctx.bus.emit('interact:prompt', null);
      }
      return;
    }

    // Show contextual [E] Jump / Zipline prompt when not near a target chimney.
    if (!blockPrompt && this.level.jumps.length > 0) {
      const p = this.jumps.nearestPrompt(this.player.x, this.player.z);
      if (p) {
        this.showingPrompt = true;
        this.ctx.bus.emit('interact:prompt', { label: p.label, key: 'E' });
      } else if (this.showingPrompt) {
        this.showingPrompt = false;
        this.ctx.bus.emit('interact:prompt', null);
      }
    } else if (this.showingPrompt) {
      this.showingPrompt = false;
      if (!blockPrompt) this.ctx.bus.emit('interact:prompt', null);
    }
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.root.removeFromParent();
  }
}
