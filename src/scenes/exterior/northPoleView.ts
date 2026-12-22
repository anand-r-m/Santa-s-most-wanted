/** Region 4 (North Pole HQ) exterior view: aurora sky, captured elves + evidence tape, yard gate & boss trigger. */
import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import type { StealthLoop } from './stealthLoop';
import { ElfRescueSystem, setGateClosed } from '../../systems/elfRescue';
import { REGION_TEXT } from '../../systems/regionText';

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
  private bannerEl: HTMLDivElement | null = null;
  private bannerLeft = 0;
  private promptEl: HTMLDivElement | null = null;
  private cleanups: (() => void)[] = [];

  constructor(
    private ctx: GameContext,
    private scene: THREE.Scene,
    private level: Level,
    private player: Player,
    private stealth: StealthLoop,
    /** Returns false when it can't start yet (another duel is starting): tried again next frame. */
    private onStartBoss: () => boolean,
    private onOpenRiddle: (id: string) => void,
  ) {
    this.active = level.northPole;
    this.rescue = new ElfRescueSystem(level.elves);
    if (!this.active) return;

    this.root.name = 'north-pole-view';
    this.scene.add(this.root);
    this.buildAurora();
    this.buildElves();
    this.buildGate();
    this.mountOverlay();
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
    const ringGeo = new THREE.RingGeometry(0.65, 0.85, 24).rotateX(-Math.PI / 2);
    for (const e of this.level.elves) {
      const x = e.tile[0] + 0.5;
      const z = e.tile[1] + 0.5;
      const mesh = this.ctx.assets.create('elf').root;
      mesh.position.set(x, 0, z);
      this.root.add(mesh);

      const col = e.lock === 'riddle' ? '#FF8C42' : '#FFD447';
      const tape = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75, depthWrite: false }),
      );
      tape.position.set(x, 0.04, z);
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
    gate.position.set(gx, 0.7, gz + 0.5); // centred on the 2-tile gap (gx-1, gx)
    this.root.add(gate);
    this.gateMesh = gate;
    setGateClosed(this.level, true); // the gate really blocks until every elf is free (BUGS.md B09)
  }

  private mountOverlay(): void {
    const b = document.createElement('div');
    b.style.cssText = 'position:fixed;bottom:92px;left:50%;transform:translateX(-50%);background:#FFF8E7;color:#141A33;border:2px solid #141A33;border-radius:12px;padding:8px 16px;font-weight:800;font-size:14px;max-width:85vw;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.35);opacity:0;transition:opacity 0.2s;pointer-events:none;z-index:25;';
    this.ctx.ui.el.append(b);
    this.bannerEl = b;

    const p = document.createElement('div');
    p.style.cssText = 'position:fixed;bottom:144px;left:50%;transform:translateX(-50%);background:#141A33;color:#FFD447;border:2px solid #FFD447;border-radius:999px;padding:5px 14px;font-weight:800;font-size:13px;opacity:0;transition:opacity 0.15s;pointer-events:none;z-index:24;';
    this.ctx.ui.el.append(p);
    this.promptEl = p;
  }

  private showBanner(text: string, seconds = 3.2): void {
    if (!this.bannerEl) return;
    this.bannerEl.textContent = text;
    this.bannerEl.style.opacity = '1';
    this.bannerLeft = seconds;
  }

  private updateHud(): void {
    const label = this.ctx.ui.el.querySelector('.gifts-lbl');
    const val = this.ctx.ui.el.querySelector('.gifts-num');
    const total = this.ctx.ui.el.querySelector('.gifts-total');
    if (label) label.textContent = REGION_TEXT.northPole.hudLabel;
    if (val) val.textContent = String(this.rescue.count);
    if (total) total.textContent = ` / ${this.rescue.total}`;
  }

  update(dt: number, t: number): void {
    if (!this.active) return;
    if (this.bannerLeft > 0) {
      this.bannerLeft -= dt;
      if (this.bannerLeft <= 0 && this.bannerEl) this.bannerEl.style.opacity = '0';
    }
    if (this.aurora) {
      this.aurora.position.y = 11 + Math.sin(t * 0.6) * 0.4;
    }

    const near = !this.rescue.busy && !this.stealth.locked ? this.rescue.nearestPending(this.player.x, this.player.z) : null;
    if (this.promptEl) {
      if (near) {
        this.promptEl.textContent = this.rescue.isLocked(near.id) ? REGION_TEXT.northPole.promptUnlock : REGION_TEXT.northPole.promptRescue;
        this.promptEl.style.opacity = '1';
      } else {
        this.promptEl.style.opacity = '0';
      }
    }

    // Interact with nearest pending elf
    if (near && this.ctx.input.pressed('interact')) {
      if (this.rescue.isLocked(near.id)) {
        this.onOpenRiddle(near.id);
      } else {
        this.rescue.startUntie(near.id);
      }
    }

    const done = this.rescue.update(dt);
    if (done) {
      const vis = this.visuals.find((v) => v.id === done.elf.id);
      if (vis) {
        vis.tape.visible = false;
        vis.running = true;
      }
      this.ctx.bus.emit('elf:rescued', { elfId: done.elf.id });
      this.updateHud();
      this.showBanner(`Elf: "${done.elf.line}"`, 3.4);
      if (done.gateOpened && !this.gateOpened) {
        this.gateOpened = true;
        setGateClosed(this.level, false);
        this.showBanner(REGION_TEXT.northPole.gateOpen.replace('{n}', String(this.rescue.total)), 4.2);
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
        this.bossTriggered = !this.stealth.locked && this.onStartBoss();
      }
    }
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.bannerEl?.remove();
    this.promptEl?.remove();
    if (this.active) {
      this.scene.remove(this.root);
    }
  }
}
