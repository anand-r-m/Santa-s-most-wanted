/**
 * Krampus before the boss fight. He paces in the workshop yard next to Santa's impounded sleigh (the camera visits him
 * at the start), taunts after every freed elf, and when the last one is free he smashes the gate and hunts Santa,
 * faster and faster, until he catches him.
 */
import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import type { ModelInstance } from '../../core/assets/registry';
import type { StealthLoop } from './stealthLoop';
import { Mover } from '../../entities/enemies/mover';
import { addSilhouette } from '../../render/silhouette';
import { EXTERIOR, type ExteriorConfig } from '../../systems/exteriorConfig';
import { REGION_TEXT } from '../../systems/regionText';

const C = EXTERIOR.krampus;
/** The camera visit plays once per page load, not on every retry. */
let introSeen = false;

/** Running speed after `t` seconds of hunting. */
export const huntSpeed = (t: number, h: ExteriorConfig['krampus']['hunt'] = C.hunt): number => Math.min(h.maxSpeed, h.startSpeed + h.rampPerSecond * t);

/** 0 → 1 → 0 over the camera visit (`t` seconds after it began), null when it isn't running. */
export function introWeight(t: number, i: ExteriorConfig['krampus']['intro'] = C.intro): number | null {
  if (t < 0 || t >= i.seconds) return null;
  const k = Math.min(1, t / i.easeSeconds, (i.seconds - t) / i.easeSeconds);
  return k * k * (3 - 2 * k);
}

export class KrampusHunt {
  private state: 'yard' | 'roar' | 'hunt' = 'yard';
  private timer = 0;
  private introT: number;
  private introSaid = false;
  private mover: Mover;
  private model: ModelInstance;
  private yaw = 0;
  /** Pacing clock: stands still at the left end (clear of the candy-cane tower) while the camera visits. */
  private paceT = 0;
  private walked = 0;
  private saidGoal = false;
  private readonly yard: { x: number; z: number };

  constructor(
    private ctx: GameContext,
    root: THREE.Object3D,
    level: Level,
    private player: Player,
    private stealth: StealthLoop,
    private kick: (amount: number) => void,
    /** `wait` = after the banner on screen, instead of replacing it. */
    private say: (text: string, seconds: number, wait?: boolean) => void,
  ) {
    const [yx, yz] = level.bossGate!.yardTile;
    this.yard = { x: yx - 1.5, z: yz + 1.2 };
    this.introT = introSeen ? Infinity : -C.intro.delaySeconds;
    this.mover = new Mover(level.grid, this.yard.x, this.yard.z, 0.45, 0.4);
    this.model = ctx.assets.create('krampus');
    this.model.root.scale.multiplyScalar(C.scale);
    addSilhouette(this.model.root, EXTERIOR.silhouette.enemy);
    const sleigh = ctx.assets.create('hol_sled_long').root;
    sleigh.position.set(yx, 0, yz - 2);
    sleigh.rotation.y = Math.PI / 2;
    root.add(this.model.root, sleigh);
  }

  /** The camera visit is over (or was skipped: already seen). */
  get introOver(): boolean {
    return this.introT >= C.intro.seconds;
  }

  /** A little in front of him, so he stands above the speech banner. */
  get look(): { x: number; z: number; k: number } | null {
    const k = introWeight(this.introT);
    return k === null ? null : { x: this.yard.x + 0.5, z: this.yard.z + 0.5, k };
  }

  /** The gate goes down when he sets off. */
  get smashed(): boolean {
    return this.state === 'hunt';
  }

  get caught(): boolean {
    if (this.state !== 'hunt') return false;
    return this.timer >= C.hunt.forceSeconds || Math.hypot(this.mover.x - this.player.x, this.mover.z - this.player.z) <= C.hunt.catchRadius;
  }

  /** After the elf's own line has been read. */
  taunt(freed: number): void {
    const line = REGION_TEXT.northPole.krampusTaunts[freed - 1];
    if (!line) return;
    this.say(line, 4.5, true);
    this.ctx.bus.emit('audio:play', { id: 'krampus_stomp' });
  }

  startHunt(): void {
    if (this.state !== 'yard') return;
    this.state = 'roar';
    this.timer = 0;
    this.stealth.callOff();
    this.stealth.boss = { x: this.mover.x, z: this.mover.z, state: 'chase', active: true };
    this.ctx.bus.emit('audio:play', { id: 'krampus_roar' });
    this.ctx.bus.emit('boss:music', { active: true, phase: 1 });
    this.kick(C.hunt.shake * 1.5);
    this.say(REGION_TEXT.northPole.krampusHunt, 3);
  }

  update(dt: number, t: number): void {
    this.timer += dt;
    if (this.introT < C.intro.seconds) {
      this.introT += Math.min(dt, 0.05);
      if (this.introT >= 0 && !this.introSaid) {
        this.introSaid = introSeen = true;
        this.say(REGION_TEXT.northPole.krampusIntro, C.intro.seconds);
        this.ctx.bus.emit('audio:play', { id: 'krampus_roar' });
      }
    }
    const m = this.mover, r = this.model.root;
    let hop: number;
    if (this.state === 'yard') {
      if (this.introT >= C.intro.seconds) this.paceT += dt;
      const a = this.paceT * C.paceHz * Math.PI * 2 - Math.PI / 2;
      m.x = this.yard.x + Math.sin(a) * C.paceMeters;
      this.yaw = Math.cos(a) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      if (this.look) this.yaw = Math.PI / 4; // faces the camera for his big line
      hop = Math.abs(Math.sin(t * 4)) * 0.05;
    } else {
      this.yaw = Math.atan2(this.player.x - m.x, this.player.z - m.z);
      if (this.state === 'roar') {
        hop = Math.abs(Math.sin(this.timer * 18)) * 0.12;
        if (this.timer >= C.hunt.roarSeconds) {
          this.state = 'hunt';
          this.timer = 0;
        }
      } else {
        this.run(dt);
        hop = Math.abs(Math.sin((this.walked / C.hunt.strideMeters) * Math.PI)) * 0.25;
      }
    }
    const d = Math.atan2(Math.sin(this.yaw - r.rotation.y), Math.cos(this.yaw - r.rotation.y));
    r.rotation.y += d * Math.min(1, dt * 8);
    r.position.set(m.x, hop, m.z);
    this.model.update(dt);
  }

  private run(dt: number): void {
    const m = this.mover, h = C.hunt;
    if (!this.saidGoal) {
      this.saidGoal = true;
      this.say(REGION_TEXT.northPole.krampusGoal, h.forceSeconds);
    }
    m.setGoal({ x: this.player.x, z: this.player.z });
    const ox = m.x, oz = m.z;
    m.update(dt, huntSpeed(this.timer));
    const step = Math.hypot(m.x - ox, m.z - oz);
    if (step > 1e-4) this.yaw = Math.atan2(m.x - ox, m.z - oz);
    const before = Math.floor(this.walked / h.strideMeters);
    this.walked += step;
    if (Math.floor(this.walked / h.strideMeters) !== before) {
      const near = Math.max(0, 1 - Math.hypot(m.x - this.player.x, m.z - this.player.z) / 16);
      this.ctx.bus.emit('audio:play', { id: 'krampus_stomp', at: { x: m.x, z: m.z } });
      if (near > 0) this.kick(h.shake * near);
    }
    if (this.stealth.boss) Object.assign(this.stealth.boss, { x: m.x, z: m.z });
  }

  dispose(): void {
    this.stealth.boss = null;
  }
}
