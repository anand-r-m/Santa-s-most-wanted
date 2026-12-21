/** Region 4 (North Pole HQ) exterior view: aurora sky, captured elves + evidence tape, yard gate & boss trigger. */
import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import type { StealthLoop } from './stealthLoop';
import { ElfRescueSystem } from '../../systems/elfRescue';

interface ElfVisual {
  id: string;
  mesh: THREE.Object3D;
  tape: THREE.Object3D;
  running: boolean;
  runTime: number;
}

export class NorthPoleView {
  readonly active: boolean;
  readonly rescue: ElfRescueSystem;
  private root = new THREE.Group();
  private visuals: ElfVisual[] = [];
  private gateMesh: THREE.Object3D | null = null;
  private gateOpened = false;
  private bossTriggered = false;
  private aurora: THREE.Mesh | null = null;
  private cleanups: (() => void)[] = [];

  constructor(
    private ctx: GameContext,
    private scene: THREE.Scene,
    private level: Level,
    private player: Player,
    private stealth: StealthLoop,
    private onStartBoss: () => void,
  ) {
    this.active = level.northPole;
    this.rescue = new ElfRescueSystem(level.elves);
    if (!this.active) return;

    this.root.name = 'north-pole-view';
    this.scene.add(this.root);
    this.buildAurora();
    this.buildElves();
    this.buildGate();
    this.updateHud();

    this.cleanups.push(
      ctx.bus.on('lock:solved', ({ houseId }) => {
        if (this.rescue.elves.some((e) => e.id === houseId)) {
          this.rescue.unlock(houseId);
          this.rescue.startUntie(houseId);
        }
      }),
    );
  }

  get busy(): boolean {
    return this.active && this.rescue.busy;
  }

  private buildAurora(): void {
    const geo = new THREE.PlaneGeometry(56, 8, 16, 1);
    const pos = geo.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const c1 = new THREE.Color('#2EE59D');
    const c2 = new THREE.Color('#7C4DFF');
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getX(i) + 28) / 56;
      const c = c1.clone().lerp(c2, Math.sin(t * Math.PI));
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.aurora = new THREE.Mesh(geo, mat);
    this.aurora.position.set(this.level.grid.w * 0.5, 11, -6);
    this.aurora.rotation.x = 0.25;
    this.root.add(this.aurora);
  }

  private buildElves(): void {
    const tapeMat = new THREE.MeshBasicMaterial({ color: '#FFD447' });
    const tapeGeo = new THREE.BoxGeometry(1.1, 0.06, 0.06);
    for (const e of this.level.elves) {
      const x = e.tile[0] + 0.5;
      const z = e.tile[1] + 0.5;
      const mesh = this.ctx.assets.create('elf').root;
      mesh.position.set(x, 0, z);
      this.root.add(mesh);

      const tape = new THREE.Group();
      tape.position.set(x, 0.55, z);
      for (let i = 0; i < 4; i++) {
        const bar = new THREE.Mesh(tapeGeo, tapeMat);
        bar.rotation.y = (i * Math.PI) / 2;
        bar.position.set(Math.sin((i * Math.PI) / 2) * 0.55, 0, Math.cos((i * Math.PI) / 2) * 0.55);
        tape.add(bar);
      }
      this.root.add(tape);
      this.visuals.push({ id: e.id, mesh, tape, running: false, runTime: 0 });
    }
  }

  private buildGate(): void {
    if (!this.level.bossGate) return;
    const [gx, gz] = this.level.bossGate.tile;
    const gate = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.4, 0.3),
      new THREE.MeshStandardMaterial({ color: '#E12D39', roughness: 0.5 }),
    );
    gate.position.set(gx + 0.5, 0.7, gz + 0.5);
    this.root.add(gate);
    this.gateMesh = gate;
  }

  private updateHud(): void {
    const label = document.querySelector('.hud-gifts-label');
    const val = document.querySelector('.hud-gifts-val');
    if (label) label.textContent = 'ELVES RESCUED';
    if (val) val.textContent = `${this.rescue.count}/${this.rescue.total}`;
  }

  update(dt: number, t: number): void {
    if (!this.active) return;
    if (this.aurora) {
      this.aurora.position.y = 11 + Math.sin(t * 0.6) * 0.4;
    }

    // Interact with nearest pending elf
    if (this.ctx.input.pressed('interact') && !this.rescue.busy && !this.stealth.locked) {
      const near = this.rescue.nearestPending(this.player.x, this.player.z);
      if (near) {
        if (this.rescue.isLocked(near.id)) {
          this.ctx.bus.emit('lock:open', { houseId: near.id });
        } else {
          this.rescue.startUntie(near.id);
        }
      }
    }

    const done = this.rescue.update(dt);
    if (done) {
      const vis = this.visuals.find((v) => v.id === done.elf.id);
      if (vis) {
        vis.tape.visible = false;
        vis.running = true;
      }
      if (done.gateOpened && !this.gateOpened) {
        this.gateOpened = true;
      }
    }

    for (const v of this.visuals) {
      if (v.running) {
        v.runTime += dt;
        v.mesh.position.z += dt * 4.5;
        v.mesh.position.y = Math.abs(Math.sin(v.runTime * 12)) * 0.25;
        if (v.runTime > 1.8) v.mesh.visible = false;
      }
    }

    if (this.gateOpened && this.gateMesh && this.gateMesh.position.x < this.level.bossGate!.tile[0] + 3.0) {
      this.gateMesh.position.x += dt * 3.0;
    }

    // Trigger Krampus boss when walking into the workshop yard
    if (this.gateOpened && !this.bossTriggered && this.level.bossGate) {
      const [yx, yz] = this.level.bossGate.yardTile;
      const dx = yx + 0.5 - this.player.x;
      const dz = yz + 0.5 - this.player.z;
      if (dx * dx + dz * dz <= 4.0) {
        this.bossTriggered = true;
        this.onStartBoss();
      }
    }
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    if (this.active) {
      this.scene.remove(this.root);
    }
  }
}
