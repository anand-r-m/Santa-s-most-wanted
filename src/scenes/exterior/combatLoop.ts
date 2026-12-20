/**
 * Santa's fighting for one exterior: cookies (health), candy-cane combo, lunge hits from tax agents, the three
 * abilities, fight noise → Wanted, hit-stop + screen shake, VFX and the combat UI. The scene constructs it after the
 * StealthLoop and calls update() each frame. Combat is off while suspended (inside a house) or locked (busted).
 */
import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import type { Enemy } from '../../entities/enemies/enemy';
import type { CameraRig } from '../../render/cameraRig';
import type { Puffs } from '../../render/particles/puffs';
import { CombatVfx } from '../../render/combatVfx';
import { LungeMarkers } from '../../render/lungeMarkers';
import { HitFlash } from '../../render/hitFlash';
import { CombatUi, type SlotStates } from '../../ui/combatUi';
import { WorldPops } from '../../ui/worldTags';
import { visibility } from '../../world/detection';
import { yawTo } from '../../world/sight';
import { PlayerHealth } from '../../systems/combat/health';
import { inMeleeArc, MeleeCombo } from '../../systems/combat/melee';
import { pickTarget } from '../../systems/combat/aim';
import { parseAbilities, type CombatConfig } from '../../systems/combat/combatConfig';
import { AbilityActions } from './abilityActions';
import { hittableEnemies, type CombatWorld } from './combatWorld';
import type { StealthLoop } from './stealthLoop';
import { mountCombatDebug } from './combatDebug';
import abilitiesJson from '../../data/abilities.json';

export const ABILITIES = parseAbilities(abilitiesJson);

export class CombatLoop implements CombatWorld {
  readonly health: PlayerHealth;
  readonly melee: MeleeCombo;
  readonly actions: AbilityActions;
  readonly vfx = new CombatVfx();
  private markers = new LungeMarkers();
  private ui: CombatUi;
  private pops: WorldPops;
  private santaFlash: HitFlash;
  private hitStop = 0;
  private clock = 0;
  private lastFight = -Infinity;
  private suspended = false;
  private cleanups: (() => void)[] = [];
  private wrappedSeen = new Set<string>();
  private cfg: CombatConfig;
  /** Last camera seen by update() (debug: spawn at cursor). */
  camera: THREE.Camera | null = null;

  constructor(
    private ctx: GameContext,
    scene: THREE.Scene,
    private level: Level,
    private player: Player,
    private stealth: StealthLoop,
    private rig: CameraRig,
    private puffs: Puffs,
    private canAct: () => boolean,
  ) {
    this.cfg = ctx.config.player.combat;
    this.health = new PlayerHealth(this.cfg.hp, this.cfg.invulnSeconds);
    this.melee = new MeleeCombo(this.cfg.melee);
    this.actions = new AbilityActions(ABILITIES, this.cfg.aim, this);
    this.ui = new CombatUi(ctx.ui, ctx.inputMode, ABILITIES);
    this.pops = new WorldPops(ctx.ui);
    this.santaFlash = new HitFlash(player.root);
    scene.add(this.vfx.root, this.markers.root);
    const bus = ctx.bus;
    this.cleanups.push(
      bus.on('input:attack', () => this.canUse() && this.melee.press()),
      bus.on('input:ability', ({ slot }) => this.canUse() && this.actions.use(slot, this.player.x, this.player.z, this.player.motion.facing)),
      bus.on('ability:used', ({ id }) => id === 'ho_ho_ho' && this.ui.big(ABILITIES.hoHoHo.text)),
      // Milk & cookies indoors (the interior scene emits it; this loop owns health).
      bus.on('player:healed', ({ amount }) => {
        if (this.health.heal(amount) > 0) this.announce();
      }),
    );
    this.announce();
    if (ctx.debug) this.cleanups.push(mountCombatDebug(ctx.debug, this, stealth, player));
  }

  // --- CombatWorld ---
  get bus() { return this.ctx.bus; }
  get grid() { return this.level.grid; }
  get clouds() { return this.stealth.clouds; }
  get enemies(): readonly Enemy[] { return this.stealth.enemies; }

  shake(amount: number): void {
    if (this.ctx.settings().reduceShake) return;
    this.rig.kick(amount * this.ctx.config.combat.shakeStrength);
  }

  /** Noise from the fight + Wanted from anyone who can see it (once per cooldown). */
  fight(x: number, z: number, noiseRadius: number, source: string): void {
    if (noiseRadius > 0) this.bus.emit('noise:emitted', { x, z, radius: noiseRadius, source });
    const f = this.cfg.fight;
    if (this.clock - this.lastFight < f.cooldownSeconds || this.stealth.undetectable) return;
    if (!this.enemies.some((e) => this.sees(e, x, z))) return;
    this.lastFight = this.clock;
    this.bus.emit('wanted:add', { amount: f.wantedAmount, source: 'fight' });
  }

  private sees(e: Enemy, x: number, z: number): boolean {
    if (!e.active || !e.watcher.enabled) return false;
    const w = e.watcher;
    return visibility(this.stealth.clouds, e.type.vision, e.type.awareness, { x: e.x, z: e.z, facing: e.facing }, x, z, w.mods) > 0;
  }

  onHit(e: Enemy, x: number, z: number, kind: string): void {
    this.bus.emit('combat:hit', { x, z, kind, targetId: e.id });
    if (e.wrapped) this.onDefeated(e);
    this.fight(x, z, 0, kind);
  }

  onDefeated(e: Enemy): void {
    if (this.wrappedSeen.has(e.id)) return;
    this.wrappedSeen.add(e.id);
    this.vfx.ribbonBurst(e.x, e.z);
    this.bus.emit('combat:defeated', { x: e.x, z: e.z, enemyId: e.id });
  }

  private canUse(): boolean {
    return !this.suspended && this.canAct() && !this.health.dead;
  }

  setSuspended(on: boolean): void {
    this.suspended = on;
    this.ui.setHidden(on);
    if (on) this.melee.reset();
  }

  /** True during the ~50 ms freeze on a melee hit: the scene passes dt = 0 to Santa and the enemies. */
  get frozen(): boolean {
    return this.hitStop > 0;
  }

  private announce(): void {
    this.bus.emit('player:health', { hp: this.health.hp, max: this.health.max });
  }

  /** Damage to Santa (lunge). Handles i-frames, knockback, shake, flash and arrest at 0 cookies. */
  hurtPlayer(amount: number, by: Enemy, source: string): boolean {
    if (this.stealth.locked || !this.health.damage(amount, this.player.invulnerable)) return false;
    const m = this.player.motion;
    const l = Math.hypot(m.x - by.x, m.z - by.z) || 1;
    m.impulse(((m.x - by.x) / l) * this.cfg.hurtKnockback, ((m.z - by.z) / l) * this.cfg.hurtKnockback);
    this.shake(this.cfg.hurtShake);
    this.puffs.emit(m.x, m.z, 6, 0, 0, 0.5);
    this.bus.emit('player:damaged', { amount, hp: this.health.hp, source });
    this.bus.emit('combat:hit', { x: m.x, z: m.z, kind: 'lunge', targetId: 'santa' });
    this.announce();
    if (this.health.dead) this.stealth.arrestResisting(by);
    return true;
  }

  update(dt: number, t: number, camera: THREE.Camera): void {
    this.clock += dt;
    this.camera = camera;
    const h = this.health;
    h.update(dt);
    this.actions.cooldowns.update(dt);
    this.hitStop = Math.max(0, this.hitStop - dt);
    const live = !this.suspended && this.canAct() && !h.dead && dt > 0;
    if (live) {
      this.updateMelee(dt);
      this.actions.update(dt);
      this.lungeHits();
    } else if (!this.suspended) this.actions.update(0);
    this.vfx.update(dt, t, this.stealth.clouds.clouds, ABILITIES.coalBomb.cloud.fadeSeconds);
    this.markers.update(this.enemies, t);
    this.santaFlash.set(h.invulnerable && Math.floor(t * 14) % 2 === 0 ? 0.7 : 0);
    this.drawEnemies(camera);
    this.pops.update(dt, camera);
    this.ui.update(dt, this.slotStates(), this.suspended);
  }

  /** Inside a house: keep the ability buttons greyed out and the cooldown clocks honest (they do not tick). */
  background(dt: number): void {
    this.ui.update(dt, this.slotStates(), true);
  }

  private slotStates(): SlotStates {
    const m = this.player.motion;
    const cd = this.actions.cooldowns;
    const slot = (id: string) => ({ remaining: cd.remaining(id), fraction: cd.fraction(id) });
    return {
      attack: { remaining: 0, fraction: 0 },
      dash: { remaining: m.dashCooldown, fraction: m.dashCooldown / Math.max(0.01, this.ctx.config.player.dash.cooldown) },
      ability1: slot('snowball'),
      ability2: slot('coal_bomb'),
      ability3: slot('ho_ho_ho'),
    };
  }

  private updateMelee(dt: number): void {
    const mc = this.melee, c = this.cfg.melee, m = this.player.motion;
    const hit = mc.update(dt);
    if (mc.takeStarted()) {
      // Assist: turn toward the nearest enemy in front, and lurch forward a little.
      const t = pickTarget(m.x, m.z, m.facing, hittableEnemies(this), { ...this.cfg.aim, range: c.range + 1.2 });
      if (t) m.facing = yawTo(m.x, m.z, t.x, t.z);
      m.impulse(Math.sin(m.facing) * c.step, Math.cos(m.facing) * c.step);
      this.vfx.swing(m.x, m.z, m.facing, c.range, c.arcDeg, mc.combo);
      this.bus.emit('combat:swing', { combo: mc.combo });
    }
    if (!hit) return;
    let any = false;
    for (const e of hittableEnemies(this)) {
      if (!inMeleeArc(m.x, m.z, m.facing, e.x, e.z, e.type.radius, c.range, c.arcDeg)) continue;
      const l = Math.hypot(e.x - m.x, e.z - m.z) || 1;
      e.hurt(hit.damage, (e.x - m.x) / l, (e.z - m.z) / l, hit.knockback);
      this.puffs.emit(e.x, e.z, 3, 0, 0, 0.7);
      this.onHit(e, e.x, e.z, 'melee');
      any = true;
    }
    if (!any) return;
    this.hitStop = (c.hitStopMs / 1000) * this.ctx.config.combat.hitStopScale;
    this.fight(m.x, m.z, c.noiseRadius, 'melee');
    if (hit.combo === 3) this.shake(0.12);
  }

  /** A lunging tax agent that touches Santa grabs him (1 cookie). One contact per dash. */
  private lungeHits(): void {
    const m = this.player.motion;
    for (const e of this.enemies) {
      const lg = e.lunge;
      if (!lg || lg.phase !== 'dash' || lg.hit || !e.type.attack) continue;
      if (Math.hypot(e.x - m.x, e.z - m.z) > e.type.attack.hitRadius) continue;
      lg.hit = true;
      this.hurtPlayer(e.type.attack.damage, e, e.type.id);
    }
  }

  /** HP pips (only once hit) and the wrapped presents' "mmph!". */
  private drawEnemies(camera: THREE.Camera): void {
    for (const e of this.enemies) {
      const c = e.combat;
      this.ui.setPips(e.id, c.hp, c.maxHp, c.maxHp > 0 && c.hurt && !c.wrapped && e.active, e.x, e.type.markHeight - 0.15, e.z, camera);
      if (e.wrapped) {
        this.onDefeated(e);
        if (e.takeMmph()) this.pops.show(ABILITIES.text.mmph, e.x, 1.2, e.z);
      }
    }
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.santaFlash.dispose();
    this.vfx.dispose();
    this.markers.dispose();
    this.ui.dispose();
    this.pops.dispose();
  }
}
