/**
 * Stealth inside a house: the parent (a normal Enemy with the shared brain, on the room grid, with its own
 * DetectionSystem), Santa's footstep / dash / toy noise, the sleeping kid's wake meter, and the arrest.
 * All noise goes out as `noise:emitted` and comes back in through the bus, so future noise sources
 * (M6 abilities, M7 failed riddles) reach the parent and the kid the same way.
 */
import type * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Player } from '../../entities/player';
import type { RoomPlan } from '../../world/roomPlan';
import type { InteriorConfig } from '../../systems/interiorConfig';
import { tuneEnemies } from '../../systems/difficulty';
import { DetectionSystem, type Noise } from '../../world/detection';
import { Enemy } from '../../entities/enemies/enemy';
import { enemyType } from '../../entities/enemies/spawn';
import { ENEMIES } from '../exterior/stealthLoop';
import { SleepingKid } from '../../entities/sleepingKid';
import { FootstepNoise, ToyField } from '../../systems/noise';
import { WakeMeter } from '../../systems/wakeMeter';
import type { KidTalkEffect } from '../../systems/kidTalk';
import { hideSpotAt, isTiptoeing } from '../../systems/hiding';
import { EnemyMarks, mountSpottedToast, showBusted, type MarkKind } from '../../ui/enemyMarks';
import { showArrest } from '../../ui/arrest';
import { chargeFor, locationFor, nightClock, parseArrest } from '../../ui/arrestData';
import arrestJson from '../../data/arrestCharges.json';

const ARREST = parseArrest(arrestJson);

export interface StealthSetup {
  houseId: string;
  levelId: string;
  levelName: string;
  nightProgress: () => number;
  /** Santa's top speed while tiptoeing (m/s): at or below it near a hiding spot = hidden. */
  tiptoeSpeed: number;
  /** Mattress height for the kid. */
  bed: { x: number; y: number; z: number; rotY: number };
  /** Multiplies how fast noise fills the wake meter (tutorial-easy houses < 1). */
  wakeMul?: number;
}

export class InteriorStealth {
  readonly detection: DetectionSystem;
  readonly parent: Enemy;
  readonly kid: SleepingKid;
  readonly wake: WakeMeter;
  readonly steps: FootstepNoise;
  readonly toys: ToyField;
  /** Debug: Santa can't be seen, heard or caught. */
  undetectable = false;
  /** The hiding spot Santa is tiptoeing in (id), or null. Hidden = watchers can't see him (never during a chase). */
  hiddenIn: string | null = null;
  /** Noises this frame (the scene's props view squeaks toys, debug draws rings). */
  readonly heard: Noise[] = [];
  private marks: EnemyMarks;
  private toast: ReturnType<typeof mountSpottedToast>;
  private lastSpot = -Infinity;
  private clock = 0;
  private busted: { enemy: Enemy; t: number; screen: boolean } | null = null;
  private cleanups: (() => void)[] = [];

  constructor(private ctx: GameContext, scene: THREE.Scene, private plan: RoomPlan, private cfg: InteriorConfig, private s: StealthSetup, rng: () => number) {
    this.detection = new DetectionSystem(plan.grid, ENEMIES.detectionHz);
    const mods = ctx.progress.mods;
    const type = enemyType(tuneEnemies(ENEMIES, mods), 'parent', 'interior parent');
    const start = plan.patrol[0]!;
    this.parent = new Enemy({ id: 'parent#1', type, x: start.x, z: start.z, facing: 0, waypoints: plan.patrol, rng }, plan.grid, ctx.assets, ENEMIES);
    scene.add(this.parent.root, this.parent.cone.root);
    this.detection.add(this.parent.watcher);
    this.kid = new SleepingKid(ctx.assets, s.bed.x, s.bed.y, s.bed.z, s.bed.rotY);
    scene.add(this.kid.root);
    // Difficulty and upgrades: Deep Sleeper Dust slows the fill, Soft Boots quiets the footsteps.
    const amounts = Object.fromEntries(Object.entries(cfg.wake.amounts).map(([k, a]) => [k, mods.get('wake.fill', a) * (s.wakeMul ?? 1)]));
    this.wake = new WakeMeter({ ...cfg.wake, amounts, hearing: mods.get('wake.hearing', cfg.wake.hearing) }, s.bed.x, s.bed.z);
    this.steps = new FootstepNoise({ ...cfg.noise, walk: { ...cfg.noise.walk, radius: mods.get('noise.footstep', cfg.noise.walk.radius) }, run: { ...cfg.noise.run, radius: mods.get('noise.footstep', cfg.noise.run.radius) } });
    this.toys = new ToyField(plan.toys.map((t) => ({ id: t.id, x: t.x, z: t.z })), cfg.noise.toy);
    this.marks = new EnemyMarks(ctx.ui, ENEMIES.text);
    this.toast = mountSpottedToast(ctx.ui, ENEMIES.text.spotted);
    const bus = ctx.bus;
    this.cleanups.push(
      bus.on('noise:emitted', (n) => {
        if (this.undetectable || this.busted) return;
        this.heard.push(n);
        this.detection.noise(n);
        this.wake.hear(n);
      }),
      bus.on('player:dashed', ({ x, z }) => {
        if (!this.busted) bus.emit('noise:emitted', this.steps.dash(x, z));
      }),
      // The kid sits up; the talk-your-way-out dialogue (interiorModals) then calls resolveKidTalk().
      bus.on('interior:kidWoke', () => this.kid.sitUp()),
    );
  }

  get locked(): boolean {
    return this.busted !== null;
  }

  /** The dialogue's result: the kid lies back down (wake meter reset), or screams: Wanted + the parent comes to look. */
  resolveKidTalk(fx: KidTalkEffect): void {
    if (fx.asleep) {
      this.kid.sitUp(false);
      this.wake.sleep(fx.wakeReset ?? 0);
      return;
    }
    this.ctx.bus.emit('wanted:add', { amount: fx.wanted, source: 'kid_woke' });
    if (!fx.parentComes) return;
    const k = this.plan.template.kidSearch;
    if (this.parent.state !== 'chase') this.parent.brain.dispatch(k[0] + 0.5, k[1] + 0.5);
  }

  /** While a modal (dialogue, letter, gift picker) holds the world still: only the kid's animation and the head marks. */
  idle(dt: number, camera: THREE.Camera): void {
    this.kid.update(dt);
    this.draw(0, camera);
  }

  /** `detectable` false while Santa is in the flue (drop / climb). */
  update(dt: number, t: number, player: Player, camera: THREE.Camera, detectable: boolean): void {
    this.heard.length = 0;
    this.clock += dt;
    this.kid.update(dt);
    if (this.busted) return this.updateBusted(dt, camera);
    const bus = this.ctx.bus;
    const m = player.motion;
    if (detectable) {
      const step = this.steps.update(dt, m.x, m.z, m.speed, m.dashing);
      if (step) bus.emit('noise:emitted', step);
      for (const toy of this.toys.update(dt, m.x, m.z)) bus.emit('noise:emitted', this.toys.noise(toy));
    }
    this.wake.update(dt);
    if (this.wake.takeWoke()) bus.emit('interior:kidWoke', { houseId: this.s.houseId });
    // Mid-chase a spot only works once the parent has lost sight of him.
    const lost = this.parent.state !== 'chase' || !this.parent.watcher.perception.sees;
    const spot = detectable && lost && !m.dashing ? hideSpotAt(this.plan.hides, m.x, m.z, this.cfg.hide.range) : null;
    this.hiddenIn = spot && isTiptoeing(m.speed, this.s.tiptoeSpeed) ? spot.id : null;
    const visible = detectable && !this.undetectable && this.hiddenIn === null;
    const p = this.parent;
    const indoor = p.brain.indoor;
    if (indoor) indoor.occupied = this.plan.hides.find((h) => h.id === this.hiddenIn) ?? null;
    const decayMul = this.hiddenIn === null ? 1 : (indoor?.cfg.hiddenDecayMul ?? 1);
    this.detection.update(dt, { x: player.x, z: player.z, detectable: visible, decayMul });
    for (const ev of p.update(dt, t)) {
      if (ev !== 'spotted') continue;
      bus.emit('player:spotted', { enemyId: p.id, enemyType: p.type.id });
      if (p.type.wantedOnSpot > 0 && this.clock - this.lastSpot >= ENEMIES.wanted.spotCooldownSeconds) {
        this.lastSpot = this.clock;
        bus.emit('wanted:add', { amount: p.type.wantedOnSpot, source: p.type.id });
        this.toast.show();
      }
    }
    if (visible && p.canCatch && !player.invulnerable && Math.hypot(p.x - player.x, p.z - player.z) <= ENEMIES.catchRadius) this.arrest(p);
    this.draw(t, camera);
  }

  private draw(t: number, camera: THREE.Camera): void {
    const p = this.parent;
    p.updateCone(t);
    const s = p.state, a = p.watcher.perception.awareness;
    let kind: MarkKind = 'none';
    if (s === 'chase') kind = 'alert';
    else if (p.brain.looking) kind = 'hmm';
    else if (s === 'suspicious' || s === 'search') kind = 'sus';
    else if (a >= p.type.timing.suspiciousAt && p.watcher.perception.sees) kind = 'sus';
    this.marks.set(p.id, kind, p.x, p.type.markHeight, p.z, camera, kind === 'sus' && s === 'patrol' ? 0.5 + a / 2 : 1);
  }

  private arrest(e: Enemy): void {
    this.busted = { enemy: e, t: 0, screen: false };
    this.ctx.bus.emit('player:arrested', { enemyType: e.type.id, enemyId: e.id });
    this.cleanups.push(showBusted(this.ctx.ui, ENEMIES.text.busted));
  }

  private updateBusted(dt: number, camera: THREE.Camera): void {
    const b = this.busted!;
    b.t += dt;
    this.parent.model.update(dt);
    this.draw(0, camera);
    if (b.screen || b.t < ENEMIES.bustSeconds) return;
    b.screen = true;
    const type = b.enemy.type.id;
    const rng = Math.random;
    const { officer, charge } = chargeFor(ARREST, type, rng);
    const pause = this.ctx.pause;
    pause.set('arrest', true);
    const leave = (type: 'retry' | 'toHome') => () => {
      pause.set('arrest', false);
      this.ctx.bus.emit('flow:event', { type });
    };
    this.cleanups.push(
      showArrest(this.ctx.ui, ARREST, {
        arrestedBy: `${officer}, ${this.s.levelName}`,
        location: locationFor(ARREST, type, rng),
        time: nightClock(this.s.nightProgress(), ARREST.night.startHour, ARREST.night.endHour),
        charge,
      }, leave('retry'), leave('toHome')),
      () => pause.set('arrest', false),
    );
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.parent.dispose();
    this.kid.dispose();
    this.marks.dispose();
    this.toast.dispose();
  }
}
