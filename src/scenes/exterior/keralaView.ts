import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import type { StealthLoop } from './stealthLoop';
import type { DawnTimer } from '../../systems/dawnTimer';
import { awarenessLightMultiplier } from '../../systems/lightShadow';
import { carolNoiseMultiplier, createCarolTeam, isHiddenInCarolTeam, stepCarolTeam, type CarolTeamState } from '../../systems/carolTeam';
import { boardFerry, createFerry, nearFerryJetty, stepFerry, type FerryState } from '../../systems/ferryBoat';
import { createHouseboat, stepHouseboat, type HouseboatState } from '../../systems/houseboatTourist';
import { auntyEffect } from '../../systems/aunty';
import { DIALOGUE_FILE, DialogueDeck, dialoguesInPool } from '../../systems/dialogue';
import { seededRng } from '../../core/rng';
import { Portraits } from '../../render/portrait';
import { DialogueBox } from '../../ui/dialogue';
import { WorldPops } from '../../ui/worldTags';
import { VisionConeMesh } from '../../render/visionCone';
import { ENEMIES } from './stealthLoop';
import { REGION_TEXT } from '../../systems/regionText';

const SWEAT_BARKS = REGION_TEXT.kerala.sweatBarks;

interface FerryView {
  state: FerryState;
  mesh: THREE.Object3D;
}

interface CarolView {
  state: CarolTeamState;
  root: THREE.Group;
  members: THREE.Group[];
}

interface BoatView {
  state: HouseboatState;
  mesh: THREE.Object3D;
  cone: VisionConeMesh;
}

/**
 * R3 Kerala Backwaters exterior layer: light & shadow pools, water mist / fireflies / reflections,
 * ferry jetties (vallam crossings), carol teams, drifting houseboat tourist, sweating Santa,
 * and the Neighbourhood Aunty dialogue watcher. Completely dormant for non-Kerala levels.
 */
export class KeralaView {
  readonly active: boolean;
  private root = new THREE.Group();
  private lightPoolMeshes: THREE.Mesh[] = [];
  private lightPoolDebug = false;
  private ferries: FerryView[] = [];
  private activeFerry: FerryView | null = null;
  private ferryPromptShown = false;
  private lapT = 0;
  private carols: CarolView[] = [];
  private freezeCarols = false;
  private wasInCarol = false;
  private boats: BoatView[] = [];
  private fireflies: THREE.Points | null = null;
  private fireflyBase: Float32Array | null = null;
  private sweatDrops: THREE.Mesh[] = [];
  private sweatTimer = 0;
  private barkTimer = 8;
  private pops: WorldPops;
  private dialogue: DialogueBox | null = null;
  private portraits: Portraits | null = null;
  private auntyDeck: DialogueDeck | null = null;
  private cleanups: (() => void)[] = [];

  constructor(
    private ctx: GameContext,
    private scene: THREE.Scene,
    private level: Level,
    private player: Player,
    private stealth: StealthLoop,
    private dawn: DawnTimer,
    /** E belongs to something else right now (a delivery that just started, a riddle, another scene). */
    private blocked: () => boolean = () => false,
  ) {
    this.active = level.kerala;
    this.pops = new WorldPops(ctx.ui);
    if (!this.active) return;

    this.root.name = 'kerala-view';
    this.scene.add(this.root);

    // Wire stealth hooks (light/shadow multiplier, carol masking/hiding, Aunty dialogue)
    stealth.lightShadowMul = (x, z) => awarenessLightMultiplier(level.lightShadow, x, z);
    stealth.carolHidden = (x, z) => isHiddenInCarolTeam(this.carols.map((c) => c.state), x, z);
    stealth.carolNoiseMul = (x, z) => carolNoiseMultiplier(this.carols.map((c) => c.state), x, z);

    this.dialogue = new DialogueBox(ctx.ui, ctx.input, ctx.inputMode, DIALOGUE_FILE.ui);
    this.portraits = new Portraits(ctx.view.renderer, ctx.assets);
    this.auntyDeck = new DialogueDeck(dialoguesInPool('aunty'), seededRng(`${level.id}:aunty:${Date.now()}`));
    stealth.onAuntyCatch = () => this.openAuntyDialogue();

    this.buildLightPools();
    this.buildWaterFx();
    this.buildFerries();
    this.buildCarolTeams();
    this.buildHouseboats();
    this.buildSweat();

    this.cleanups.push(
      ctx.bus.on('input:interact', () => this.tryBoardNearestFerry()),
    );

    const d = ctx.debug;
    if (d) {
      this.cleanups.push(
        d.button('light pools', () => {
          this.lightPoolDebug = !this.lightPoolDebug;
          for (const m of this.lightPoolMeshes) {
            const mat = m.material as THREE.MeshBasicMaterial;
            mat.opacity = this.lightPoolDebug ? 0.38 : 0.17;
          }
        }),
        d.button('spawn aunty', () => {
          this.stealth.spawn('aunty', this.player.x + 2.2, this.player.z + 0.5);
        }),
        d.button('freeze carols', () => {
          this.freezeCarols = !this.freezeCarols;
        }),
      );
    }
  }

  get busy(): boolean {
    return this.activeFerry !== null || (this.dialogue?.active ?? false);
  }

  get talking(): boolean {
    return this.dialogue?.active ?? false;
  }

  get ridingFerry(): boolean {
    return this.activeFerry !== null;
  }

  private buildLightPools(): void {
    const ls = this.level.lightShadow;
    if (!ls.enabled) return;
    for (const p of ls.pools) {
      const geo = new THREE.CircleGeometry(p.radius, 28).rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: p.color,
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(geo, mat);
      disc.position.set(p.x, 0.04, p.z);
      this.root.add(disc);
      this.lightPoolMeshes.push(disc);
    }
  }

  private buildWaterFx(): void {
    // Light mist ribbon hovering over the main canal (z ≈ 13..17)
    const mist = new THREE.Mesh(
      new THREE.PlaneGeometry(this.level.grid.w, 4.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x6fd3c8, transparent: true, opacity: 0.09, depthWrite: false }),
    );
    mist.position.set(this.level.grid.w / 2, 0.05, 15);
    this.root.add(mist);

    // Stretched star-lantern reflections shimmering on the water
    const reflColors = [0xf2c94c, 0xe0468c, 0x3fd0d4, 0xd6342e];
    for (const p of this.level.lightShadow.pools) {
      if (p.z < 10 || p.z > 20) continue;
      const col = reflColors[Math.floor(p.x) % reflColors.length]!;
      const rq = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 2.2).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.24, depthWrite: false }),
      );
      rq.position.set(p.x, -0.31, p.z < 15 ? 13.9 : 16.1);
      this.root.add(rq);
    }

    // Sparse warm fireflies drifting above the banks and canal
    const count = 42;
    const pos = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const rng = seededRng('kerala-fireflies');
    for (let i = 0; i < count; i++) {
      const x = 2 + rng() * (this.level.grid.w - 4);
      const y = 0.6 + rng() * 2.4;
      const z = 2 + rng() * (this.level.grid.h - 4);
      pos[i * 3] = base[i * 3] = x;
      pos[i * 3 + 1] = base[i * 3 + 1] = y;
      pos[i * 3 + 2] = base[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xf7e68c, size: 0.22, transparent: true, opacity: 0.85 });
    this.fireflies = new THREE.Points(geo, mat);
    this.fireflyBase = base;
    this.root.add(this.fireflies);
  }

  private buildFerries(): void {
    for (const def of this.level.ferries) {
      const state = createFerry(def);
      const inst = this.ctx.assets.create('vallam_boat');
      inst.root.position.set(state.x, -0.18, state.z);
      inst.root.rotation.y = state.facing;
      this.root.add(inst.root);
      this.ferries.push({ state, mesh: inst.root });
    }
  }

  private buildCarolTeams(): void {
    const shirtColors = [0x3fd0d4, 0xf2c94c, 0xd6342e, 0xe0468c];
    for (const def of this.level.carolTeams) {
      const state = createCarolTeam(def);
      const root = new THREE.Group();
      const members: THREE.Group[] = [];
      // 3 singers + 1 drummer + 1 Santa-costume member (offsets in local space)
      const offsets: [number, number][] = [[0, 0], [-0.65, -0.35], [0.65, -0.35], [0, -0.75]];
      offsets.forEach(([ox, oz], i) => {
        const m = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.2, 0.42, 3, 6),
          new THREE.MeshLambertMaterial({ color: shirtColors[i % shirtColors.length]! }),
        );
        body.position.y = 0.5;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 7, 5),
          new THREE.MeshLambertMaterial({ color: 0xb87a50 }),
        );
        head.position.y = 0.98;
        m.add(body, head);
        if (i === 2) {
          // Carol Santa hat
          const hat = new THREE.Mesh(
            new THREE.ConeGeometry(0.18, 0.34, 6),
            new THREE.MeshLambertMaterial({ color: 0xd6342e }),
          );
          hat.position.y = 1.24;
          m.add(hat);
        }
        if (i === 3) {
          // Drum carried in front
          const drum = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 0.24, 8),
            new THREE.MeshLambertMaterial({ color: 0xf4ebd6 }),
          );
          drum.position.set(0, 0.55, 0.24);
          drum.rotation.x = Math.PI / 2;
          m.add(drum);
        }
        m.position.set(ox, 0, oz);
        root.add(m);
        members.push(m);
      });
      // Soft ambient mask ring on the ground
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(def.maskRadius - 0.08, def.maskRadius, 32).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xf2c94c, transparent: true, opacity: 0.22, depthWrite: false }),
      );
      ring.position.y = 0.05;
      root.add(ring);
      root.position.set(state.x, 0, state.z);
      this.root.add(root);
      this.carols.push({ state, root, members });
    }
  }

  private buildHouseboats(): void {
    for (const def of this.level.houseboats) {
      const state = createHouseboat(def, this.ctx.progress.mods);
      const inst = this.ctx.assets.create('houseboat');
      inst.root.position.set(state.x, -0.22, state.z);
      inst.root.scale.setScalar(0.82);
      const cone = new VisionConeMesh(this.level.grid, ENEMIES.cone);
      this.root.add(inst.root, cone.root);
      this.stealth.detection.add(state.watcher);
      this.boats.push({ state, mesh: inst.root, cone });
    }
  }

  private buildSweat(): void {
    const geo = new THREE.SphereGeometry(0.055, 5, 4);
    const mat = new THREE.MeshBasicMaterial({ color: 0x9ff3ff, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.root.add(m);
      this.sweatDrops.push(m);
    }
  }

  private tryBoardNearestFerry(): void {
    if (this.activeFerry || this.dialogue?.active || this.blocked()) return;
    for (const fv of this.ferries) {
      const side = nearFerryJetty(fv.state, this.player.x, this.player.z);
      if (side) {
        boardFerry(fv.state, side);
        this.activeFerry = fv;
        this.ctx.bus.emit('player:ferry', { riding: true });
        this.ctx.bus.emit('interact:prompt', null);
        this.ferryPromptShown = false;
        this.pops.show(REGION_TEXT.kerala.ferryBoard, fv.state.x, 1.8, fv.state.z);
        return;
      }
    }
  }

  private openAuntyDialogue(): void {
    if (!this.dialogue || !this.auntyDeck || !this.portraits || this.dialogue.active) return;
    const def = this.auntyDeck.next();
    this.dialogue.open({
      def,
      vars: {},
      portrait: this.portraits.get(def.speaker.portrait, def.speaker.mood),
      onDone: (outcome) => {
        const fx = auntyEffect(outcome);
        this.pops.show(fx.pop, this.player.x, 2.2, this.player.z);
        this.ctx.bus.emit('dialogue:done', {
          dialogueId: def.id,
          outcome,
          choice: def.choices.findIndex((c) => c.outcome === outcome),
        });
        if (fx.heal > 0) this.ctx.bus.emit('player:healed', { amount: fx.heal, source: 'aunty_plum_cake' });
        if (fx.dawnPenalty > 0) this.dawn.secondsLeft = Math.max(0, this.dawn.secondsLeft - fx.dawnPenalty);
        if (fx.noiseRadius > 0) this.ctx.bus.emit('noise:emitted', { x: this.player.x, z: this.player.z, radius: fx.noiseRadius, source: 'aunty' });
        if (fx.wanted > 0) this.ctx.bus.emit('wanted:add', { amount: fx.wanted, source: 'aunty' });
      },
    });
  }

  /** `blockPrompt`: E belongs to a house in range, whose own prompt is up. */
  update(dt: number, t: number, camera: THREE.Camera, blockPrompt = false): void {
    if (!this.active) return;
    this.dialogue?.update(dt);
    const frozen = this.dialogue?.active ?? false;

    // 1. Ferry ride (Santa stays exposed on the water!)
    if (this.activeFerry) {
      const fv = this.activeFerry;
      const step = stepFerry(fv.state, frozen ? 0 : dt); // the boat holds still while a dialogue is open (BUGS.md B24)
      this.player.motion.x = step.x;
      this.player.motion.z = step.z;
      this.player.motion.facing = fv.state.facing;
      this.player.root.position.set(step.x, 0.25, step.z);
      fv.mesh.position.set(step.x, -0.18, step.z);
      fv.mesh.rotation.y = fv.state.facing;
      this.lapT -= dt;
      if (this.lapT <= 0) {
        this.lapT = 1.4;
        this.ctx.bus.emit('audio:play', { id: 'water_lap' });
      }
      if (step.arrived) {
        this.ctx.bus.emit('player:ferry', { riding: false });
        this.player.root.position.y = 0;
        this.activeFerry = null;
      }
    } else if (!frozen) {
      const canBoard = this.ferries.some((fv) => nearFerryJetty(fv.state, this.player.x, this.player.z) !== null);
      if (canBoard && !blockPrompt) {
        // Every frame: leaving a house next to the jetty clears the shared prompt (and the touch USE button).
        this.ferryPromptShown = true;
        this.ctx.bus.emit('interact:prompt', { label: REGION_TEXT.kerala.ferryPrompt, key: 'E' });
      } else if (this.ferryPromptShown) {
        this.ferryPromptShown = false;
        if (!blockPrompt) this.ctx.bus.emit('interact:prompt', null);
      }
    }

    // 2. Carol teams
    if (!frozen) {
      for (const cv of this.carols) {
        const res = stepCarolTeam(cv.state, dt, this.freezeCarols);
        cv.root.position.set(cv.state.x, 0, cv.state.z);
        cv.root.rotation.y = cv.state.facing;
        cv.members.forEach((m, i) => {
          m.position.y = Math.abs(Math.sin(t * 4.5 + i)) * 0.08;
        });
        if (res.drumBeat && Math.hypot(cv.state.x - this.player.x, cv.state.z - this.player.z) < 22) {
          this.ctx.bus.emit('audio:play', { id: 'carol_drum', at: { x: cv.state.x, z: cv.state.z } });
        }
      }
      const inCarol = isHiddenInCarolTeam(this.carols.map((c) => c.state), this.player.x, this.player.z);
      if (inCarol && !this.wasInCarol) {
        this.pops.show(REGION_TEXT.kerala.carolHidden, this.player.x, 2.0, this.player.z);
      }
      this.wasInCarol = inCarol;
    }

    // 3. Drifting houseboat tourist (Wanted +1, no chase)
    if (!frozen) {
      for (const bv of this.boats) {
        const spotted = stepHouseboat(bv.state, dt, ENEMIES.wanted.spotCooldownSeconds);
        bv.mesh.position.set(bv.state.x, -0.22 + Math.sin(t * 1.4) * 0.03, bv.state.z);
        bv.mesh.rotation.y = bv.state.heading;
        const p = bv.state.watcher.perception;
        bv.cone.visible = true;
        bv.cone.update(
          bv.state.watcher.pose.x,
          bv.state.watcher.pose.z,
          bv.state.watcher.pose.facing,
          { range: bv.state.def.range, angleDeg: bv.state.def.angleDeg, nearRadius: 0 },
          p.awareness,
          p.spotted,
          p.sees,
          t,
        );
        if (spotted && bv.state.def.wanted > 0) {
          this.ctx.bus.emit('wanted:add', { amount: bv.state.def.wanted, source: 'houseboat_tourist' });
          this.pops.show(REGION_TEXT.kerala.tourist, this.player.x, 2.1, this.player.z);
        }
      }
    }

    // 4. Fireflies drift
    if (this.fireflies && this.fireflyBase) {
      const attr = this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = this.fireflyBase[i]! + Math.sin(t * 0.7 + i) * 0.45;
        arr[i + 1] = this.fireflyBase[i + 1]! + Math.sin(t * 1.3 + i * 0.7) * 0.25;
        arr[i + 2] = this.fireflyBase[i + 2]! + Math.cos(t * 0.6 + i) * 0.45;
      }
      attr.needsUpdate = true;
    }

    // 5. Cosmetic Sweating Santa drops + occasional bark
    this.sweatTimer += dt;
    this.sweatDrops.forEach((drop, i) => {
      const phase = (this.sweatTimer * 1.6 + i * 0.35) % 1;
      drop.visible = phase < 0.7;
      const side = i % 2 === 0 ? 1 : -1;
      drop.position.set(
        this.player.x + side * (0.28 + phase * 0.14),
        1.45 - phase * 0.75,
        this.player.z + 0.12,
      );
    });
    if (!frozen) {
      this.barkTimer -= dt;
      if (this.barkTimer <= 0) {
        this.barkTimer = 18;
        const line = SWEAT_BARKS[Math.floor(Math.random() * SWEAT_BARKS.length)]!;
        this.pops.show(line, this.player.x, 2.15, this.player.z);
      }
    }

    this.pops.update(dt, camera);
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    for (const bv of this.boats) {
      this.stealth.detection.remove(bv.state.watcher);
      bv.cone.dispose();
    }
    this.boats.length = 0;
    this.dialogue?.dispose();
    this.pops.dispose();
    this.scene.remove(this.root);
    this.stealth.onAuntyCatch = null;
  }
}
