import * as THREE from 'three';
import type { GameContext, Scene } from './Scene';
import { disposeObject } from '../render/renderer';
import { CameraRig } from '../render/cameraRig';
import { applyLighting, parseLighting, type LightRig } from '../render/lighting';
import { Snow } from '../render/particles/snow';
import { loadLevel, type Level } from '../world/levelLoader';
import { cottageAssetIds } from '../world/cottages';
import { buildLevel, type BuiltLevel } from '../world/levelBuilder';
import { addSilhouette } from '../render/silhouette';
import { EXTERIOR } from '../systems/exteriorConfig';
import { Arrival } from './exterior/arrival';
import { Puffs } from '../render/particles/puffs';
import { Player } from '../entities/player';
import { modPlayerConfig } from '../entities/playerConfig';
import { clampAxis } from '../entities/cameraFollow';
import { mountTouchControls } from '../ui/touchControls';
import { mountKeyHints } from '../ui/keyHints';
import { gridOverlay } from '../debug/gridOverlay';
import { RegionLoop } from './exterior/regionLoop';
import { StealthLoop, stealthModels } from './exterior/stealthLoop';
import { DuelLink } from './exterior/duelLink';
import { RiddleLink } from './exterior/riddleLink';
import { RooftopView } from './exterior/rooftopView';
import { KeralaView } from './exterior/keralaView';
import { NorthPoleView } from './exterior/northPoleView';
import { showArrest } from '../ui/arrest';
import { parseArrest } from '../ui/arrestData';
import arrestJson from '../data/arrestCharges.json';
import { formatClock } from '../systems/dawnTimer';
import { JUICE } from '../systems/juice';

const ARREST = parseArrest(arrestJson);
import { setFade } from '../ui/fade';
import type { InteriorParams } from './InteriorScene';
import lightingJson from '../data/lighting.json';

const LEVELS = import.meta.glob('../data/regions/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

export function levelJson(id: string): unknown {
  const hit = Object.entries(LEVELS).find(([path]) => path.endsWith(`/${id}.json`));
  if (!hit) throw new Error(`Unknown level "${id}" (have: ${Object.keys(LEVELS).map((p) => p.split('/').pop()).join(', ')})`);
  return hit[1];
}

/**
 * Region exterior: level from JSON, Santa (M2), follow camera. ?debug=1 adds a free camera toggle.
 * Down a chimney, the interior scene is pushed on top: this scene is suspended (enemies frozen, Santa
 * hidden) but its dawn timer keeps running through background(), and its DOM HUD stays on screen.
 */
export class ExteriorScene implements Scene {
  readonly id = 'exterior' as const;
  readonly three = new THREE.Scene();
  private rig!: CameraRig;
  private ctx!: GameContext;
  private level!: Level;
  private built!: BuiltLevel;
  private lights!: LightRig;
  private snow: Snow | null = null;
  private overlay: THREE.Object3D | null = null;
  private player!: Player;
  private puffs!: Puffs;
  private region!: RegionLoop;
  private stealth!: StealthLoop;
  private duels!: DuelLink;
  private riddle!: RiddleLink;
  private rooftops!: RooftopView;
  private kerala!: KeralaView;
  private northPole!: NorthPoleView;
  private hints: ReturnType<typeof mountKeyHints> | null = null;
  private controlsOff: (() => void) | null = null;
  private arrival!: Arrival;
  private silhouette: THREE.Mesh[] = [];
  /** The first frame jumps straight to Santa (no glide from the level origin). */
  private snapNext = true;
  private lookX = 0;
  private lookZ = 0;
  private freeCam = false;
  /** The Krampus duel is on top: the dawn clock is frozen for the finale (owner decision, BUGS.md B02). */
  private bossActive = false;
  /** Another scene is on top (or the boss wipe is closing). */
  private suspended = false;
  /** Caught (outside or by a parent indoors): the dawn clock stops, so "Dawn broke" can't stack on the arrest. */
  private arrested = false;
  private cleanups: (() => void)[] = [];

  get camera(): THREE.Camera {
    return this.rig.camera;
  }

  async enter(ctx: GameContext, params?: Record<string, unknown>): Promise<void> {
    this.ctx = ctx;
    const id = (params?.level as string | undefined) ?? ctx.params.get('level') ?? 'r1_village';
    this.level = loadLevel(levelJson(id), `regions/${id}.json`);
    // Upgrades: Bigger on the Inside.
    this.level.dawnSeconds = Math.round(ctx.progress.mods.get('dawn.seconds', this.level.dawnSeconds));
    const presets = parseLighting(lightingJson);
    const preset = presets[this.level.lighting];
    if (!preset) throw new Error(`Level ${id}: unknown lighting preset "${this.level.lighting}"`);

    this.rig = new CameraRig(ctx.config.camera, ctx.mobile);
    this.cleanups.push(ctx.view.onResize((w, h) => this.rig.resize(w, h)));
    this.lights = applyLighting(this.three, preset, {
      camDistance: this.rig.distance,
      shadows: !ctx.mobile,
      shadowMapSize: ctx.config.render.shadowMapSize,
    });
    const l = this.level;
    await ctx.assets.preload([
      ...Object.values(l.legend).flatMap((e) => (e.model ? [e.model] : [])),
      ...l.houses.filter((h) => h.model).map((h) => h.model),
      ...cottageAssetIds(l),
      ...l.props.map((p) => p.model),
      ...Object.values(l.chimneyModels ?? {}),
      ...stealthModels(l),
      ...(l.kerala ? ['vallam_boat', 'houseboat', 'aunty'] : []),
      ...(l.northPole ? ['elf', 'krampus', 'hol_sled_long'] : []),
      'santa',
    ]);
    if (ctx.debug) for (const w of ctx.assets.warnings) console.warn(w);
    this.built = buildLevel(this.level, ctx.assets);
    this.three.add(this.built.root);
    if (preset.snow) {
      this.snow = new Snow(ctx.mobile ? ctx.config.render.snowCountMobile : ctx.config.render.snowCount);
      this.three.add(this.snow.points);
    }
    const [px, pz] = this.level.spawns.player;
    this.puffs = new Puffs();
    this.three.add(this.puffs.mesh);
    this.player = new Player(modPlayerConfig(ctx.config.player, ctx.progress.mods), this.level.grid, ctx.assets, ctx.bus, this.puffs, px + 0.5, pz + 0.5);
    this.silhouette = addSilhouette(this.player.root, EXTERIOR.silhouette.santa);
    this.three.add(this.player.root);
    this.arrival = new Arrival(this.three, this.player, this.puffs, EXTERIOR.arrival, () => this.rig.nudge(JUICE.landNudge));
    this.rig.snap(px + 0.5, pz + 0.5);
    this.region = new RegionLoop(ctx, this.three, this.level, this.built, this.player, this.lights, (params?.regionId as string | undefined) ?? id);
    const dawn = this.region.system.dawn;
    this.stealth = new StealthLoop(ctx, this.three, this.level, () => 1 - dawn.secondsLeft / dawn.total);
    const mods = ctx.progress.mods, cc = ctx.config.player.combat;
    this.duels = new DuelLink(ctx, this.level, this.player, this.stealth, mods.getInt('health.max', cc.hp), mods.get('health.invuln', cc.invulnSeconds));
    // R4 has no locked houses: its riddle locks are the elf cages (BUGS.md B22).
    const riddleLocks = this.region.system.lockedCount + this.level.elves.filter((e) => e.lock === 'riddle').length;
    this.riddle = new RiddleLink(ctx, this.level, this.built, this.three, this.player, riddleLocks);
    // One E press does one thing: a delivery wins over a jump or the ferry, and nothing reacts under another scene.
    const eTaken = () => this.suspended || this.region.locked || this.riddle.active || this.stealth.locked;
    this.rooftops = new RooftopView(
      ctx,
      this.three,
      this.level,
      this.player,
      () => this.stealth.freezeSearchlights,
      () => { this.stealth.freezeSearchlights = !this.stealth.freezeSearchlights; },
      eTaken,
    );
    this.kerala = new KeralaView(ctx, this.three, this.level, this.player, this.stealth, dawn, eTaken);
    this.northPole = new NorthPoleView(
      ctx,
      this.three,
      this.level,
      this.player,
      this.stealth,
      () => this.startKrampusBoss(),
      (id) => this.riddle.lock.open(id),
      (a) => this.rig.kick(a),
    );
    const debugDuel = ctx.params.get('duel');
    if (debugDuel) queueMicrotask(() => this.duels.start(this.stealth.spawn(debugDuel, this.player.x + 2, this.player.z)));
    ctx.tutorial.begin((params?.regionId as string | undefined) ?? id);
    this.mountControls();
    setFade(ctx.ui, 0);
    this.cleanups.push(
      ctx.inputMode.onChange(() => this.mountControls()),
      ctx.bus.on('player:spotted', () => this.rig.pulseZoom(JUICE.spotZoom.amount, JUICE.spotZoom.inSec, JUICE.spotZoom.outSec)),
      ctx.bus.on('player:arrested', () => (this.arrested = true)),
      ctx.bus.on('player:landed', () => this.rig.nudge(JUICE.landNudge)),
      ctx.bus.on('interior:enter', ({ houseId }) => {
        const house = this.level.houses.find((h) => h.id === houseId);
        const params: InteriorParams = { houseId, levelId: this.level.id, levelName: this.level.name, room: house?.room, easy: house?.easy, nightProgress: () => 1 - dawn.secondsLeft / dawn.total };
        ctx.bus.emit('scene:push', { to: 'interior', params: params as unknown as Record<string, unknown> });
      }),
    );

    const d = ctx.debug;
    if (d) {
      d.button('boss', () => this.startKrampusBoss());
      this.cleanups.push(
        d.info('level', () => `${this.level.id} ${this.level.grid.w}×${this.level.grid.h} · ${this.level.houses.length} houses`),
        d.info('draw', () => {
          const i = ctx.view.renderer.info;
          return `${i.render.calls} calls · ${(i.render.triangles / 1000).toFixed(1)}k tris · inst ${this.built.stats.instancedMeshes}/${this.built.stats.instances} · obj ${this.built.stats.objects}`;
        }),
        d.info('focus', () => `${this.rig.focus.x.toFixed(1)}, ${this.rig.focus.z.toFixed(1)} · grid (G)`),
        d.info('player', () => {
          const m = this.player.motion;
          return `${m.x.toFixed(2)}, ${m.z.toFixed(2)} · ${m.speed.toFixed(1)} m/s · dash ${m.dashReady ? 'ready' : m.dashCooldown.toFixed(2)}${m.invulnerable ? ' · INVULN' : ''}`;
        }),
        d.button('free cam', () => (this.freeCam = !this.freeCam)),
        d.button('grid', () => this.toggleGrid()),
        d.button('bloom', () => (ctx.post.bloomEnabled = !ctx.post.bloomEnabled)),
        d.button('gallery', () => (location.search = '?gallery=1&debug=1')),
      );
    }
  }

  /** Tutorial: the first time a watcher is near, explain the cones. */
  private watchEnemies(): void {
    const tut = this.ctx.tutorial;
    if (!tut.wants('cones')) return;
    const r2 = tut.cfg.enemyNearTiles ** 2;
    for (const e of this.stealth.enemies) {
      if ((e.x - this.player.x) ** 2 + (e.z - this.player.z) ** 2 < r2) return tut.fire('enemyNear');
    }
  }

  private toggleGrid(): void {
    if (this.overlay) {
      this.three.remove(this.overlay);
      disposeObject(this.overlay);
      this.overlay = null;
    } else {
      this.overlay = gridOverlay(this.level.grid);
      this.three.add(this.overlay);
    }
  }

  /** Touch controls on touch devices, key hints on keyboard. Re-mounted when the player switches scheme. */
  private mountControls(): void {
    this.controlsOff?.();
    this.controlsOff = null;
    this.hints?.dispose();
    this.hints = null;
    const c = this.ctx;
    if (c.inputMode.kind === 'touch') {
      this.controlsOff = mountTouchControls(c.ui, c.input, c.bus, c.config.player, c.config.text);
    } else {
      this.hints = mountKeyHints(c.ui, c.config.text, c.config.player.hintSeconds);
    }
  }

  suspend(): void {
    this.setSuspended(true);
  }

  private setSuspended(on: boolean): void {
    this.suspended = on;
    this.region.setSuspended(on);
    this.stealth.setSuspended(on);
  }

  resume(result?: Record<string, unknown>): void {
    if (result && result.enemyId === 'krampus') {
      this.bossActive = false;
      this.duels.onResult(result);
      if (result.outcome === 'win') {
        const dawn = this.region.system.dawn;
        const st = this.region.stats;
        this.ctx.bus.emit('flow:event', {
          type: 'regionDone',
          result: {
            regionId: 'r4_pole',
            delivered: this.northPole.rescue.count,
            total: this.northPole.rescue.total,
            right: this.northPole.rescue.count,
            gifts: [],
            secondsLeft: Math.round(dawn.secondsLeft),
            dawnSeconds: this.level.dawnSeconds,
            spotted: st.spotted,
            woken: st.woken,
            duelsWon: st.duelsWon + 1,
            elves: this.northPole.rescue.count,
          },
        });
        return;
      }
      if (result.outcome === 'lose') {
        const cfg = { ...ARREST, retry: 'Retry boss', quit: 'Home' };
        const pool = cfg.types.krampus;
        const charge = pool?.charges[Math.floor(Math.random() * pool.charges.length)] ?? 'Failure to comply with a Licensed Bounty Contractor.';
        // Hold the game (and the dawn clock) while the arrest paper is up, like the stealth arrest does.
        const pause = this.ctx.pause;
        pause.set('arrest', true);
        const close = showArrest(
          this.ctx.ui,
          cfg,
          {
            arrestedBy: pool?.officer ?? 'Krampus, Licensed Bounty Contractor (4.9 ★)',
            location: 'North Pole Workshop Yard',
            time: formatClock(this.region.system.dawn.secondsLeft),
            charge,
          },
          () => {
            close();
            pause.set('arrest', false);
            this.startKrampusBoss();
          },
          () => {
            close();
            pause.set('arrest', false);
            this.ctx.bus.emit('flow:event', { type: 'toHome' });
          },
        );
        this.cleanups.push(close, () => pause.set('arrest', false));
        return;
      }
    }
    if (result && 'outcome' in result) this.duels.onResult(result);
    this.setSuspended(false);
  }

  /** Inside a house: only the dawn clock runs (enemies, camera and Santa are frozen). */
  background(dt: number): void {
    if (!this.bossActive && !this.arrested) this.region.background(dt, this.player);
  }

  update(dt: number, t: number): void {
    const { input, config } = this.ctx;
    const pc = config.player;
    if (input.pressed('debugGrid') && this.ctx.debug) this.toggleGrid();
    const g = this.level.grid;
    this.player.update(dt, input, this.rig, !this.freeCam && !this.arrival.falling && !this.region.locked && !this.stealth.locked && !this.rooftops.busy && !this.kerala.busy && !this.northPole.busy && !this.riddle.active);
    this.arrival.update(dt);
    for (const m of this.silhouette) m.visible = !this.player.pose; // not while he is inside a chimney
    this.rooftops.update(dt, t, this.region.locked || this.riddle.active || this.region.system.target !== null);
    this.kerala.update(dt, t, this.rig.camera, this.region.locked || this.riddle.active || this.region.system.target !== null);
    if (!this.riddle.active) this.northPole.update(dt, t);
    this.hints?.update(dt);
    this.puffs.update(dt);
    this.watchEnemies();
    if (this.freeCam) {
      // Debug free camera: WASD flies the focus; Santa stands still.
      const a = input.axis();
      if (a.x || a.y) {
        const sp = config.debug.flySpeed * dt;
        const f = this.rig.focus.clone();
        f.addScaledVector(this.rig.right, a.x * sp).addScaledVector(this.rig.forward, a.y * sp);
        this.rig.follow(f.x, f.z);
        this.rig.clamp(0, g.w, 0, g.h);
      }
    } else {
      // Follow with look-ahead along the velocity, clamped to the level (with a margin) so the edge isn't hugged.
      const k = 1 - Math.exp(-pc.camera.lookAheadRate * dt);
      const sp = Math.max(this.player.motion.speed, 1e-6);
      const f = Math.min(1, sp / pc.runSpeed);
      this.lookX += ((this.player.vx / sp) * f * pc.camera.lookAhead - this.lookX) * k;
      this.lookZ += ((this.player.vz / sp) * f * pc.camera.lookAhead - this.lookZ) * k;
      const m = pc.camera.boundsMargin;
      let fx = clampAxis(this.player.x + this.lookX, g.w, m), fz = clampAxis(this.player.z + this.lookZ, g.h, m);
      const look = this.northPole.look;
      if (look) { fx += (look.x - fx) * look.k; fz += (look.z - fz) * look.k; }
      if (this.snapNext) this.rig.snap(fx, fz);
      else this.rig.follow(fx, fz);
      this.snapNext = false;
    }
    this.rig.update(dt);
    this.region.update(this.stealth.locked ? 0 : dt, t, this.player, this.rig.camera);
    this.riddle.applyCamera(this.rig, dt);
    this.riddle.update(dt);
    // A riddle lock holds the world still (enemies, duels); the dawn clock above keeps running.
    if (!this.riddle.active && !this.kerala.busy) {
      this.stealth.update(dt, t, this.player, this.rig.camera, !this.arrival.falling && !this.northPole.peeking && !this.region.locked && !this.rooftops.busy);
      this.duels.update(dt, t, this.rig.camera);
    } else if (this.kerala.ridingFerry && !this.kerala.talking) {
      // During the ferry ride, Santa stays exposed on the water so watchers can spot him.
      this.stealth.update(dt, t, this.player, this.rig.camera, !this.region.locked && !this.rooftops.busy);
    }
    this.lights.follow(this.rig.focus);
    this.snow?.update(dt, t, this.rig.focus);
    for (const m of this.built.animated) m.update(dt);
    for (const u of this.built.updaters) (u.userData.update as (dt: number, t: number) => void)(dt, t);
  }

  controllable(): boolean {
    if (this.riddle.active || (this.kerala.busy && !this.kerala.ridingFerry)) return true; // a riddle / dialogue is open
    return !this.arrival.falling && !this.region.locked && !this.stealth.locked && !this.rooftops.busy && !this.kerala.busy && !this.northPole.busy;
  }

  private startKrampusBoss(): boolean {
    if (!this.duels.startBoss()) return false;
    this.setSuspended(true);
    this.bossActive = true;
    return true;
  }

  exit(): void {
    // Free GPU resources first: the sub-dispose calls below detach objects (enemies, views) that the sweep would miss.
    disposeObject(this.three);
    this.ctx.tutorial.end();
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.region.dispose();
    this.rooftops.dispose();
    this.kerala.dispose();
    this.northPole.dispose();
    this.riddle.dispose();
    this.duels.dispose();
    this.stealth.dispose();
    this.snow?.dispose();
    this.controlsOff?.();
    this.hints?.dispose();
    this.puffs.dispose();
    this.three.clear();
  }
}
