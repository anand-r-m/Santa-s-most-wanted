import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import { DetectionSystem } from '../../world/detection';
import { Enemy } from '../../entities/enemies/enemy';
import { tuneEnemies } from '../../systems/difficulty';
import { parseEnemies, type EnemiesConfig } from '../../entities/enemies/enemyConfig';
import { StreamerBrain } from '../../entities/enemies/youtuberKid';
import { DroneBrain, findNearestAgent } from '../../entities/enemies/drone';
import { createSearchlight, stepSearchlight, type SearchlightState } from '../../systems/searchlight';
import { VisionConeMesh } from '../../render/visionCone';
import { SearchlightMount } from '../../render/searchlightMount';
import { enemyModels, enemyType, spawnLevelEnemies, type TrapLink } from '../../entities/enemies/spawn';
import { rowsReached, WantedSystem } from '../../systems/wanted';
import { reachFrom } from '../../world/pathfinding';
import { reinforcementSpot } from '../../systems/reinforcements';
import { EXTERIOR } from '../../systems/exteriorConfig';
import { addSilhouette } from '../../render/silhouette';
import { ThreatArrows, type Threat } from '../../ui/threatArrows';
import { catchAction } from '../../systems/duel/duelRules';
import { Flashes } from '../../render/particles/flash';
import { EnemyMarks, mountSpottedToast, showBusted, type MarkKind } from '../../ui/enemyMarks';
import { showArrest } from '../../ui/arrest';
import { chargeFor, nightClock, parseArrest, pick } from '../../ui/arrestData';
import { mountStealthDebug } from './stealthDebug';
import type { EmitterInfo } from '../../core/audio/emitters';
import enemiesJson from '../../data/enemies.json';
import arrestJson from '../../data/arrestCharges.json';

export const ENEMIES = parseEnemies(enemiesJson);
const ARREST = parseArrest(arrestJson);
const view = new THREE.Vector3();

export function stealthModels(level: Level): string[] {
  return [...enemyModels(ENEMIES, level), ENEMIES.wrap.model];
}

/**
 * Enemies + detection + Wanted + arrest for one exterior. The scene constructs it, calls update() each
 * frame and reads `locked` (Santa frozen while busted). Detection runs at a fixed tick inside DetectionSystem.
 */
export class StealthLoop {
  readonly detection: DetectionSystem;
  readonly wanted: WantedSystem;
  readonly enemies: Enemy[];
  private traps: TrapLink[];
  private flashes: Flashes;
  private marks: EnemyMarks;
  private threats: ThreatArrows;
  private toast: ReturnType<typeof mountSpottedToast>;
  private lastSpot = new Map<string, number>();
  private lastSpotterType: string | null = null;
  private maxLevel = 0;
  private extras = 0;
  /** Reinforcements still to come (nowhere far enough and off screen yet). */
  private waiting: string[] = [];
  private retryIn = 0;
  private camera: THREE.Camera | null = null;
  /** Krampus sent everyone home: nobody sees, hears or catches Santa any more. */
  private calledOff = false;
  /** Krampus on the hunt: gets a red edge marker like any other hunter. */
  boss: Threat | null = null;
  private px = 0;
  private pz = 0;
  private clock = 0;
  private busted: { enemy: Enemy; t: number; screen: boolean; charge?: string } | null = null;
  private cleanups: (() => void)[] = [];
  /** enemies.json with the difficulty applied. */
  private readonly cfg: EnemiesConfig;
  private readonly reinforceMul: number;
  private debugDraw: (() => void) | null = null;
  /** Debug: Santa can't be seen, heard or caught. */
  undetectable = false;
  /** Debug: pause searchlight sweep motion. */
  freezeSearchlights = false;
  /** R3 Kerala: per-position light/shadow awareness multiplier (1.5 in light pool, 0.6 in shadow). */
  lightShadowMul: (x: number, z: number) => number = () => 1;
  /** R3 Kerala: true while Santa walks inside a carol team ("Just another carol Santa"). */
  carolHidden: (x: number, z: number) => boolean = () => false;
  /** R3 Kerala: noise radius multiplier near a carol team (0.2 when masked). */
  carolNoiseMul: (x: number, z: number) => number = () => 1;
  /** Called when the Neighbourhood Aunty reaches Santa (forces a dialogue instead of arrest). */
  onAuntyCatch: ((e: Enemy) => void) | null = null;
  readonly searchlights: { state: SearchlightState; cone: VisionConeMesh; mount: SearchlightMount }[] = [];
  /** Santa is inside a house: ignore indoor noise / dashes and hide the head marks. */
  private suspended = false;

  constructor(
    private ctx: GameContext,
    private scene: THREE.Scene,
    private level: Level,
    private nightProgress: () => number,
    private rng: () => number = Math.random,
  ) {
    const mods = ctx.progress.mods;
    const cfg = (this.cfg = tuneEnemies(ENEMIES, mods));
    this.reinforceMul = mods.get('reinforce.count', 1);
    this.detection = new DetectionSystem(level.grid, cfg.detectionHz);
    this.wanted = new WantedSystem(ctx.bus, { ...cfg.wanted, gain: mods.get('wanted.gain', 1) });
    const { enemies, traps } = spawnLevelEnemies(cfg, level, ctx.assets, rng);
    this.enemies = enemies;
    this.traps = traps;
    for (const e of enemies) this.addEnemy(e);
    for (const def of level.searchlights) {
      const state = createSearchlight(def, mods);
      const cone = new VisionConeMesh(level.grid, cfg.cone);
      const mount = new SearchlightMount(state.watcher.pose.x, state.watcher.pose.z, state.def.angleDeg);
      this.scene.add(cone.root, mount.root);
      this.detection.add(state.watcher);
      this.searchlights.push({ state, cone, mount });
    }
    this.flashes = new Flashes(cfg.flash.seconds, cfg.flash.size, cfg.flash.color);
    scene.add(this.flashes.root);
    this.marks = new EnemyMarks(ctx.ui, cfg.text);
    this.threats = new ThreatArrows(ctx.ui, EXTERIOR.threats);
    this.toast = mountSpottedToast(ctx.ui, cfg.text.spotted);
    const bus = ctx.bus;
    this.cleanups.push(
      bus.on('noise:emitted', (n) => {
        if (!this.undetectable && !this.calledOff && !this.suspended) {
          const mul = this.carolNoiseMul(n.x, n.z);
          this.detection.noise(mul === 1 ? n : { ...n, radius: n.radius * mul });
        }
      }),
      bus.on('player:dashed', ({ x, z }) => {
        if (!this.suspended) bus.emit('noise:emitted', { x, z, radius: cfg.playerNoise.dashRadius, source: 'dash' });
      }),
      bus.on('wanted:changed', ({ level: l }) => this.onWanted(l)),
    );
    if (ctx.debug) {
      const dbg = mountStealthDebug(ctx.debug, scene, this);
      this.debugDraw = dbg.update;
      this.cleanups.push(dbg.dispose);
    }
  }

  private addEnemy(e: Enemy): void {
    addSilhouette(e.root, EXTERIOR.silhouette.enemy);
    this.scene.add(e.root, e.cone.root);
    this.detection.add(e.watcher);
  }

  setSuspended(on: boolean): void {
    this.suspended = on;
    this.marks.setHidden(on);
    this.threats.setHidden(on);
  }

  /** Santa is frozen (busted beat / arrest screen / the wipe into a duel). */
  get locked(): boolean {
    return this.busted !== null || this.duelPending;
  }

  /** Called when a duelling enemy catches Santa. The owner starts the duel and later calls `endDuel()`. */
  onCatch: ((e: Enemy) => void) | null = null;
  private duelPending = false;
  /** Seconds Santa is invisible and cannot be caught (after a duel). */
  graceLeft = 0;

  /** The boss wipe is closing: Santa stands still and nobody else can catch him. */
  holdForDuel(): void {
    this.duelPending = true;
  }

  endDuel(): void {
    this.duelPending = false;
  }

  /** `detectable` false while Santa is out of play (delivery hop, inside a house). */
  update(dt: number, t: number, player: Player, camera: THREE.Camera, detectable: boolean): void {
    this.px = player.x;
    this.pz = player.z;
    this.clock += dt;
    this.camera = camera;
    this.flashes.update(dt);
    this.graceLeft = Math.max(0, this.graceLeft - dt);
    if (this.busted) return this.updateBusted(dt, t, camera);
    const inCarol = this.carolHidden(player.x, player.z);
    const visible = detectable && !this.calledOff && !this.undetectable && !inCarol && this.graceLeft <= 0;
    const lightMul = this.lightShadowMul(player.x, player.z);
    this.detection.update(dt, { x: player.x, z: player.z, detectable: visible, lightMul });
    let seen = false;
    for (const e of this.enemies) {
      for (const ev of e.update(dt, t)) this.onEvent(e, ev);
      const p = e.watcher.perception;
      if (e.active && p.sees && p.spotted && e.type.kind !== 'aunty') seen = true;
      if (e.brain instanceof StreamerBrain && e.brain.filming && visible) this.wanted.add(e.type.filmWantedPerSecond * dt);
      // Neighbourhood Aunty walks up and forces a dialogue instead of arresting Santa.
      if (e.active && e.type.kind === 'aunty' && !this.duelPending && e.state === 'chase' && visible && e.stunLeft <= 0) {
        if (Math.hypot(e.x - player.x, e.z - player.z) <= Math.max(this.cfg.catchRadius + 0.5, 1.15) && this.onAuntyCatch) {
          e.brain.standDown();
          e.watcher.awareness.reset();
          e.stunLeft = 6;
          this.onAuntyCatch(e);
          break;
        }
      }
      const act = e.active ? catchAction(
        { duel: e.type.duel, state: e.state, stunned: e.stunLeft > 0, wrapped: !!e.wrapped },
        { dist: Math.hypot(e.x - player.x, e.z - player.z), radius: this.cfg.catchRadius, santaInvulnerable: player.invulnerable, santaHidden: !visible, duelRunning: this.duelPending },
      ) : null;
      // Touching Santa outside is a duel or nothing: only a lost duel (arrestResisting) or the dawn arrests him.
      if (act && this.onCatch) {
        this.duelPending = true;
        this.onCatch(e);
        break;
      }
    }
    for (const sl of this.searchlights) {
      const edge = stepSearchlight(sl.state, dt, this.clock, this.freezeSearchlights, this.cfg.wanted.spotCooldownSeconds);
      if (sl.state.watcher.perception.sees && sl.state.watcher.perception.spotted) seen = true;
      if (edge && visible) {
        const bus = this.ctx.bus;
        bus.emit('player:spotted', { enemyId: sl.state.def.id, enemyType: 'searchlight' });
        bus.emit('audio:play', { id: 'siren_chirp' });
        if (sl.state.def.wanted > 0) {
          bus.emit('wanted:add', { amount: sl.state.def.wanted, source: 'searchlight' });
          this.toast.show();
        }
        this.alertNearestAgent(this.px, this.pz);
      }
    }
    this.wanted.update(dt, seen);
    if (this.waiting.length > 0 && (this.retryIn -= dt) <= 0) this.sendWaiting();
    this.reportAudio(dt);
    this.draw(t, camera);
    this.threats.update(dt, camera, this.boss ? [...this.enemies, this.boss] : this.enemies, player.x, player.z);
  }

  /** Feed the adaptive music (highest awareness, anyone chasing) and the spatial enemy sounds. */
  private reportAudio(dt: number): void {
    const audio = this.ctx.audio;
    let awareness = 0, chasing = false;
    const list: EmitterInfo[] = [];
    for (const e of this.enemies) {
      if (e.active) {
        awareness = Math.max(awareness, e.watcher.perception.awareness);
        if (e.state === 'chase') chasing = true;
      }
      list.push({ id: e.id, kind: e.type.kind, x: e.x, z: e.z, state: e.state, active: e.active });
    }
    for (const sl of this.searchlights) awareness = Math.max(awareness, sl.state.watcher.perception.awareness);
    audio.setThreat(this.suspended ? 0 : awareness, !this.suspended && chasing);
    audio.updateEmitters(dt, this.suspended ? [] : list);
  }

  /** Krampus wants Santa for himself: every hunter goes back to its post. */
  callOff(): void {
    this.calledOff = true;
    this.waiting = [];
    for (const e of this.enemies) {
      if (!e.active) continue;
      e.watcher.awareness.reset();
      e.watcher.enabled = false; // no cone
      e.brain.standDown();
    }
  }

  /** Route a drone / searchlight spot to the nearest active chaser so it searches Santa's position. */
  alertNearestAgent(x: number, z: number): Enemy | null {
    const reach = reachFrom(this.level.grid, [Math.floor(x), Math.floor(z)]);
    const agents = this.enemies.map((e) => ({ id: e.id, active: e.active, kind: e.type.kind, x: e.x, z: e.z, ref: e }));
    const target = findNearestAgent(agents, x, z, (a) => reach(a.x, a.z)) ?? findNearestAgent(agents, x, z);
    if (target) target.ref.brain.dispatch(x, z);
    return target?.ref ?? null;
  }

  private draw(t: number, camera: THREE.Camera): void {
    this.debugDraw?.();
    for (const sl of this.searchlights) {
      const s = sl.state;
      const p = s.watcher.perception;
      sl.cone.visible = true;
      sl.cone.update(
        s.watcher.pose.x,
        s.watcher.pose.z,
        s.facing,
        { range: s.def.range, angleDeg: s.def.angleDeg, nearRadius: 0 },
        p.awareness,
        p.spotted,
        p.sees,
        t,
      );
      sl.mount.update(s.facing, sl.cone.color);
    }
    for (const e of this.enemies) {
      e.updateCone(t);
      const s = e.state;
      const a = e.watcher.perception.awareness;
      let kind: MarkKind = 'none';
      if (!e.active) kind = 'none';
      else if (s === 'chase') kind = 'alert';
      else if (s === 'film') kind = e.brain instanceof DroneBrain ? 'alert' : 'live';
      else if (s === 'suspicious' || s === 'search') kind = 'sus';
      else if (a >= e.type.timing.suspiciousAt && e.watcher.perception.sees) kind = 'sus';
      this.marks.set(e.id, kind, e.x, e.type.markHeight, e.z, camera, kind === 'sus' && s === 'patrol' ? 0.5 + a / 2 : 1);
    }
  }

  private onEvent(e: Enemy, ev: string): void {
    const bus = this.ctx.bus;
    if (ev === 'suspicious') bus.emit('audio:play', { id: 'sus_blip', at: { x: e.x, z: e.z } });
    if (ev === 'trigger') bus.emit('audio:play', { id: 'cam_shutter', at: { x: e.x, z: e.z } });
    if (ev !== 'spotted' && ev !== 'trigger') return;
    bus.emit('player:spotted', { enemyId: e.id, enemyType: e.type.id });
    const last = this.lastSpot.get(e.id) ?? -Infinity;
    if (e.type.wantedOnSpot > 0 && this.clock - last >= this.cfg.wanted.spotCooldownSeconds) {
      this.lastSpot.set(e.id, this.clock);
      this.lastSpotterType = e.type.responder ?? e.type.id;
      bus.emit('wanted:add', { amount: e.type.wantedOnSpot, source: e.type.id });
      this.toast.show();
    }
    if ((e.type.kind === 'drone' || e.type.kind === 'shouter') && ev === 'spotted') {
      if (e.type.kind === 'drone') bus.emit('audio:play', { id: 'siren_chirp' });
      this.alertNearestAgent(this.px, this.pz);
    }
    if (ev === 'trigger') {
      this.flashes.emit(e.x, 1.1, e.z);
      const link = this.traps.find((l) => l.trap === e);
      if (link?.responder && !link.responder.active) {
        link.responder.dispatchFrom(link.door[0] + 0.5, link.door[1] + 0.5, this.px, this.pz);
      }
    }
  }

  /** Wanted level rose: reinforcements from the spawn table, once per row per attempt. */
  private onWanted(level: number): void {
    const w = this.level.wanted;
    const rows = rowsReached(w.table, this.maxLevel, level);
    this.maxLevel = Math.max(this.maxLevel, level);
    for (const r of rows) {
      enemyType(this.cfg, r.type, `${this.level.id} wanted.table`);
      for (let i = 0; i < Math.round(r.count * this.reinforceMul); i++) this.waiting.push(r.type);
    }
    this.sendWaiting();
  }

  /** Bring in the reinforcements that have somewhere to appear: far from Santa and off screen. The rest wait. */
  private sendWaiting(): void {
    this.retryIn = EXTERIOR.reinforce.retrySeconds;
    const w = this.level.wanted;
    while (this.waiting.length > 0) {
      if (this.extras >= Math.round(w.maxExtra * this.reinforceMul)) return void (this.waiting = []);
      const spot = reinforcementSpot({ grid: this.level.grid, points: w.points, px: this.px, pz: this.pz, minDist: this.cfg.wanted.spawnMinDistance, inView: (x, z) => this.inView(x, z) });
      if (!spot) return;
      const type = this.waiting.shift()!;
      this.extras++;
      const at = { x: spot.tile[0] + 0.5, z: spot.tile[1] + 0.5 };
      const to = spot.patrol ? { x: spot.patrol[0] + 0.5, z: spot.patrol[1] + 0.5 } : { x: Math.floor(this.px) + 0.5, z: Math.floor(this.pz) + 0.5 };
      const e = this.spawn(type, at.x, at.z, `${type}+${this.extras}`, [at, to]);
      if (!spot.patrol) e.brain.dispatch(this.px, this.pz);
    }
  }

  /** Is a standing person at (x, z) on screen, or just outside it? */
  private inView(x: number, z: number): boolean {
    if (!this.camera) return false;
    const m = 1 + EXTERIOR.reinforce.viewMargin;
    this.camera.updateMatrixWorld();
    return [0, 2].some((y) => {
      view.set(x, y, z).project(this.camera!);
      return Math.abs(view.x) < m && Math.abs(view.y) < m;
    });
  }

  /** Add an enemy to the running level (reinforcements, debug spawns). */
  spawn(typeId: string, x: number, z: number, id?: string, waypoints: { x: number; z: number }[] = []): Enemy {
    const type = enemyType(this.cfg, typeId, 'spawn');
    this.extras += id ? 0 : 1;
    const e = new Enemy({ id: id ?? `${typeId}*${this.extras}`, type, x, z, facing: 0, waypoints, rng: this.rng }, this.level.grid, this.ctx.assets, this.cfg);
    this.enemies.push(e);
    this.addEnemy(e);
    return e;
  }

  /** Santa ran out of cookies: arrested for resisting (5 charges in arrestCharges.json). */
  arrestResisting(by: Enemy): void {
    if (this.busted) return;
    this.arrest(by, 'resisting');
  }

  private arrest(e: Enemy, charge?: string): void {
    this.busted = { enemy: e, t: 0, screen: false, charge };
    this.ctx.bus.emit('player:arrested', { enemyType: e.type.id, enemyId: e.id });
    this.cleanups.push(showBusted(this.ctx.ui, this.cfg.text.busted));
  }

  private updateBusted(dt: number, t: number, camera: THREE.Camera): void {
    const b = this.busted!;
    b.t += dt;
    for (const e of this.enemies) e.model.update(dt);
    this.draw(t, camera);
    if (b.screen || b.t < this.cfg.bustSeconds) return;
    b.screen = true;
    const type = b.charge ?? b.enemy.type.id;
    const { officer, charge } = chargeFor(ARREST, type, this.rng);
    const extraType = !b.charge && this.lastSpotterType && this.lastSpotterType !== type && ARREST.types[this.lastSpotterType] ? this.lastSpotterType : null;
    const pause = this.ctx.pause;
    pause.set('arrest', true);
    const leave = (type: 'retry' | 'toHome') => () => {
      pause.set('arrest', false);
      this.ctx.bus.emit('flow:event', { type });
    };
    this.cleanups.push(
      showArrest(this.ctx.ui, ARREST, {
        arrestedBy: `${officer}, ${this.level.name}`,
        location: pick(ARREST.locations, this.rng),
        time: nightClock(this.nightProgress(), ARREST.night.startHour, ARREST.night.endHour),
        charge,
        extra: extraType ? chargeFor(ARREST, extraType, this.rng).charge : undefined,
      }, leave('retry'), leave('toHome')),
      () => pause.set('arrest', false),
    );
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    for (const e of this.enemies) e.dispose();
    for (const sl of this.searchlights) {
      sl.cone.dispose();
      sl.mount.dispose();
    }
    this.searchlights.length = 0;
    this.flashes.dispose();
    this.marks.dispose();
    this.threats.dispose();
    this.toast.dispose();
    this.wanted.dispose();
  }
}
