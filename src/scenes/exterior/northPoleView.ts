/** Region 4 (North Pole HQ) exterior view: aurora sky, captured elves + evidence tape, yard gate & boss trigger. */
import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import type { StealthLoop } from './stealthLoop';
import { ElfRescueSystem, setGateClosed } from '../../systems/elfRescue';
import { KrampusHunt } from './krampusHunt';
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
  private krampus: KrampusHunt | null = null;
  private aurora: THREE.Mesh | null = null;
  private bannerEl: HTMLDivElement | null = null;
  private bannerLeft = 0;
  private bannerNext: [string, number][] = [];
  /** The prompt on screen (the shared chip, and the USE button on touch). */
  private prompt: string | null = null;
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
    /** Camera shake (Krampus's hooves). */
    kick: (amount: number) => void = () => {},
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
    if (level.bossGate) {
      this.krampus = new KrampusHunt(ctx, this.root, level, player, stealth, kick, (s, sec, wait) => {
        if (wait) this.bannerNext.push([s, sec]);
        else { this.bannerNext = []; this.showBanner(s, sec); }
      });
    }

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
    return this.active && (this.rescue.busy || this.peeking);
  }

  /** The camera is visiting Krampus: Santa stands still and nobody notices him. */
  get peeking(): boolean {
    return this.look !== null;
  }

  get introOver(): boolean {
    return this.krampus?.introOver ?? true;
  }

  /** Where the camera should look instead of Santa; `k` 0..1 blends from him to there. */
  get look(): { x: number; z: number; k: number } | null {
    return this.krampus?.look ?? null;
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
    b.style.cssText = 'position:fixed;bottom:140px;left:50%;transform:translateX(-50%);background:#FFF8E7;color:#141A33;border:2px solid #141A33;border-radius:12px;padding:8px 16px;font-weight:800;font-size:14px;max-width:85vw;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.35);opacity:0;transition:opacity 0.2s;pointer-events:none;z-index:25;';
    this.ctx.ui.el.append(b);
    this.bannerEl = b;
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

  /** Through the bus like every other prompt: phones only show the USE button for `interact:prompt` (BUGS.md S26). */
  private setPrompt(label: string | null): void {
    if (label === this.prompt) return;
    this.prompt = label;
    this.ctx.bus.emit('interact:prompt', label ? { label, key: 'E' } : null);
  }

  update(dt: number, t: number): void {
    if (!this.active) return;
    if (this.bannerLeft > 0) {
      this.bannerLeft -= dt;
      const next = this.bannerLeft <= 0 ? this.bannerNext.shift() : undefined;
      if (next) this.showBanner(...next);
      else if (this.bannerLeft <= 0 && this.bannerEl) this.bannerEl.style.opacity = '0';
    }
    if (this.aurora) {
      this.aurora.position.y = 11 + Math.sin(t * 0.6) * 0.4;
    }

    const near = !this.busy && !this.stealth.locked ? this.rescue.nearestPending(this.player.x, this.player.z) : null;
    this.setPrompt(near ? (this.rescue.isLocked(near.id) ? REGION_TEXT.northPole.promptUnlock : REGION_TEXT.northPole.promptRescue) : null);

    // Interact with nearest pending elf
    if (near && this.ctx.input.pressed('interact')) {
      this.setPrompt(null);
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
      this.bannerNext = [];
      this.showBanner(`Elf: "${done.elf.line}"`, 3);
      if (done.gateOpened && !this.gateOpened) {
        this.gateOpened = true;
        setGateClosed(this.level, false);
        this.krampus?.startHunt();
      } else this.krampus?.taunt(this.rescue.count);
    }

    for (const v of this.visuals) {
      if (v.running) {
        v.runTime += dt;
        v.mesh.position.z += dt * 4.5;
        v.mesh.position.y = Math.abs(Math.sin(v.runTime * 12)) * 0.25;
        if (v.runTime > 1.8) v.mesh.visible = false;
      }
    }

    const k = this.krampus;
    if (!k) return;
    k.update(dt, t);
    // He smashes the gate flat on his way out.
    if (k.smashed && this.gateMesh && this.gateMesh.rotation.x < Math.PI / 2) {
      this.gateMesh.rotation.x = Math.min(Math.PI / 2, this.gateMesh.rotation.x + dt * 7);
      this.gateMesh.position.y = 0.15 + 0.55 * Math.cos(this.gateMesh.rotation.x);
      this.gateMesh.position.z += dt * 4;
    }
    if (k.caught && !this.bossTriggered) {
      this.bossTriggered = !this.stealth.locked && this.onStartBoss();
      if (this.bossTriggered && this.bannerEl) { this.bannerLeft = 0; this.bannerEl.style.opacity = '0'; }
    }
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.krampus?.dispose();
    this.bannerEl?.remove();
    this.setPrompt(null);
    if (this.active) {
      this.scene.remove(this.root);
    }
  }
}
