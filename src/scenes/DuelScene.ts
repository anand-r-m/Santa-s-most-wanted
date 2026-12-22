import * as THREE from 'three';
import type { GameContext, Scene } from './Scene';
import { disposeObject } from '../render/renderer';
import { CameraRig } from '../render/cameraRig';
import { applyLighting, parseLighting } from '../render/lighting';
import { Snow } from '../render/particles/snow';
import { Puffs } from '../render/particles/puffs';
import { CombatVfx } from '../render/combatVfx';
import { HitFlash } from '../render/hitFlash';
import { DuelTelegraph } from '../render/duelTelegraph';
import { arenaGrid, buildArena } from '../render/duelArena';
import { Player } from '../entities/player';
import { modPlayerConfig } from '../entities/playerConfig';
import { CombatUi, type SlotStates } from '../ui/combatUi';
import { DuelHud } from '../ui/duelHud';
import { showVs, type Wipe } from '../ui/duelCards';
import { WorldPops } from '../ui/worldTags';
import { parseAbilities, isAbilityId, type AbilityId } from '../systems/combat/combatConfig';
import { AbilityVfx } from '../render/duelAbilityVfx';
import type { PlayerHealth } from '../systems/combat/health';
import { parseDuels, duelFor, type DuelsConfig } from '../systems/duel/duelConfig';
import { DuelSim, NO_INPUT, type DuelEvent, type DuelInput, type DuelOutcome } from '../systems/duel/duelSim';
import { KRAMPUS_BARKS } from '../systems/duel/krampusBoss';
import { ENEMIES } from './exterior/stealthLoop';
import { DuelEnemyView } from './duel/duelEnemyView';
import { mountDuelDebug } from './duel/duelDebug';
import { Stampede } from './duel/stampede';
import { SpiritHint } from './duel/spiritHint';
import duelsJson from '../data/duels.json';
import abilitiesJson from '../data/abilities.json';
import lightingJson from '../data/lighting.json';
import { tuneDuel } from '../systems/difficulty';
import { JUICE, SlowMo } from '../systems/juice';

export const DUELS = parseDuels(duelsJson);
export const ABILITIES = parseAbilities(abilitiesJson);

/** What the exterior passes on scene:push. */
export interface DuelParams {
  enemyId: string;
  /** Key into duels.json `enemies` (the enemy type's `duel`). */
  duelId: string;
  levelId: string;
  /** Lighting preset id of the level (the arena uses the same night rules). */
  lighting: string;
  health: PlayerHealth;
  /** Duels Diplomatic Immunity can still save (lost duel → escape with 1 cookie). */
  saves?: number;
  /** The wipe the exterior closed; the duel opens it behind the VS card and closes it again at the end. */
  wipe: Wipe;
}

/** What the duel hands back through scene:pop. */
export interface DuelResult {
  outcome: DuelOutcome;
  enemyId: string;
  /** Diplomatic Immunity was used: the exterior counts one save as spent. */
  saved?: boolean;
}

type Phase = 'vs' | 'fight' | 'end';

/**
 * A 1v1 duel in a small themed arena (reused by the Krampus boss in M12). The exterior stays suspended underneath:
 * its dawn clock keeps running (background) and its HUD stays on screen. All rules live in systems/duel/duelSim.ts.
 */
export class DuelScene implements Scene {
  readonly id = 'duel' as const;
  readonly three = new THREE.Scene();
  private rig!: CameraRig;
  private ctx!: GameContext;
  private p!: DuelParams;
  private cfg: DuelsConfig = DUELS;
  private sim!: DuelSim;
  private player!: Player;
  private puffs!: Puffs;
  private vfx = new CombatVfx();
  private abVfx = new AbilityVfx();
  private loadout: AbilityId[] = ['snowball', 'coal_bomb', 'ho_ho_ho'];
  private saved = false;
  private tele = new DuelTelegraph();
  private enemyView!: DuelEnemyView;
  private santaFlash!: HitFlash;
  private stampede!: Stampede;
  private spiritHint!: SpiritHint;
  private snow: Snow | null = null;
  private ui!: CombatUi;
  private hud!: DuelHud;
  private pops!: WorldPops;
  private phase: Phase = 'vs';
  private queue: DuelInput = { ...NO_INPUT };
  private endT = 0;
  private result: DuelOutcome | null = null;
  private cancelVs: (() => void) | null = null;
  private cleanups: (() => void)[] = [];

  get camera(): THREE.Camera {
    return this.rig.camera;
  }

  /** Test / debug access to the rules. */
  get state(): DuelSim {
    return this.sim;
  }

  async enter(ctx: GameContext, params?: Record<string, unknown>): Promise<void> {
    this.ctx = ctx;
    const p = params as Partial<DuelParams> | undefined;
    if (!p || !p.duelId || !p.health || !p.wipe || !p.enemyId) throw new Error('DuelScene needs { enemyId, duelId, health, wipe } params');
    this.p = p as DuelParams;
    const def = tuneDuel(duelFor(this.cfg, p.duelId), ctx.progress.mods);
    const A = this.cfg.arena;
    const isBoss = p.duelId === 'krampus';
    const type = isBoss ? null : Object.values(ENEMIES.types).find((t) => t.duel === p.duelId);
    if (!isBoss && !type) throw new Error(`No enemy type has duel "${p.duelId}"`);
    const enemyModel = isBoss ? 'krampus' : type!.model;
    await ctx.assets.preload([enemyModel, 'santa', ENEMIES.wrap.model, Stampede.MODEL]);

    const presets = parseLighting(lightingJson);
    const preset = presets[p.lighting ?? ''] ?? presets.r1_night ?? Object.values(presets)[0]!;
    this.rig = new CameraRig({ ...ctx.config.camera, zoom: 1 }, ctx.mobile);
    this.cleanups.push(ctx.view.onResize((w, h) => this.rig.setViewHeight((ctx.mobile ? A.viewHeightMobile : A.viewHeight) * (isBoss ? A.bossViewMul : 1), w, h)));
    const lights = applyLighting(this.three, preset, { camDistance: this.rig.distance, shadows: !ctx.mobile, shadowMapSize: ctx.config.render.shadowMapSize, shadowExtent: 12 });
    const c = A.gridSize / 2;
    this.rig.snap(c, c);
    lights.follow(this.rig.focus);
    if (preset.snow) {
      this.snow = new Snow(ctx.mobile ? ctx.config.render.snowCountMobile : ctx.config.render.snowCount);
      this.three.add(this.snow.points);
    }
    const theme = this.cfg.arenas[p.levelId ?? ''] ?? this.cfg.arenas.default!;
    this.three.add(buildArena(theme, A.radius, c, c, ctx.config.render.glowMax));

    const grid = arenaGrid(A.gridSize, A.radius);
    this.puffs = new Puffs();
    this.player = new Player(modPlayerConfig(ctx.config.player, ctx.progress.mods), grid, ctx.assets, ctx.bus, this.puffs, c + A.santaStartDist, c);
    this.player.combatEnabled = true;
    this.player.motion.facing = -Math.PI / 2;
    this.santaFlash = new HitFlash(this.player.root);
    const enemyTypeForView = (type ?? { model: 'krampus', modelScale: 1.65, speed: 2.6, radius: 0.9, duel: 'krampus' }) as typeof ENEMIES.types[string];
    this.enemyView = new DuelEnemyView(ctx.assets, ENEMIES, enemyTypeForView, this.three, c - A.enemyStartDist, c);
    this.three.add(this.player.root, this.puffs.mesh, this.vfx.root, this.tele.root, this.abVfx.root);

    this.stampede = new Stampede(ctx.assets, c, c, A.radius);
    this.three.add(this.stampede.root);

    const pl = this.player;
    const mods = ctx.progress.mods;
    this.loadout = ctx.progress.loadout.filter(isAbilityId).slice(0, 3);
    const melee = ctx.config.player.combat.melee;
    // Upgrades: Candy Cane Polish adds melee damage.
    const combat = { ...ctx.config.player.combat, melee: { ...melee, damage: melee.damage.map((d) => mods.get('melee.damage', d)) as [number, number, number] } };
    this.sim = new DuelSim({
      cfg: this.cfg, def, combat, abilities: ABILITIES, health: p.health, isBoss,
      loadout: this.loadout, cooldownMul: mods.get('ability.cooldown', 1), saves: p.saves ?? 0,
      spiritStart: mods.get('spirit.start', 0), spiritGain: mods.get('spirit.gain', 1),
      santa: { get x() { return pl.x; }, get z() { return pl.z; }, get facing() { return pl.motion.facing; }, set facing(f: number) { pl.motion.facing = f; },
        get invulnerable() { return pl.invulnerable; }, impulse: (vx, vz) => pl.motion.impulse(vx, vz), drive: (vx, vz) => { pl.motion.vx = vx; pl.motion.vz = vz; } },
      arena: { cx: c, cz: c, r: A.radius }, isSolid: (x, z) => grid.isSolid(x, z), rng: Math.random,
    });

    this.ui = new CombatUi(ctx.ui, ctx.inputMode, ABILITIES, this.loadout, this.cfg.spirit.text.slot);
    this.hud = new DuelHud(ctx.ui, this.cfg.text, def.name, def.hp, () => (this.queue.escape = true), isBoss);
    this.hud.mountSpirit(this.cfg.spirit.text.meter);
    this.spiritHint = new SpiritHint(ctx, this.hud, this.cfg.spirit);
    this.pops = new WorldPops(ctx.ui);
    ctx.ui.el.classList.add('in-duel');
    const bus = ctx.bus;
    this.cleanups.push(
      () => ctx.ui.el.classList.remove('in-duel'),
      bus.on('input:attack', () => (this.queue.attack = true)),
      bus.on('input:super', () => (this.queue.super = true)),
      bus.on('input:ability', ({ slot }) => (this.queue.ability = slot)),
      bus.on('input:interact', () => (this.queue.escape = true)),
    );
    if (ctx.debug) this.cleanups.push(mountDuelDebug(ctx.debug, this.sim, p.health));
    bus.emit('duel:start', { enemyId: p.enemyId, duelId: p.duelId });
    this.cancelVs = showVs(ctx.ui, this.cfg.text, { enemyName: def.name, enemyTitle: def.title }, this.cfg.timing.vsSeconds, () => this.startFight());
    p.wipe.uncover();
  }

  controllable(): boolean {
    return this.phase === 'fight';
  }

  private startFight(): void {
    this.cancelVs = null;
    this.phase = 'fight';
    if (this.sim.isBoss) this.hud.setBark(KRAMPUS_BARKS.start, 2.8);
  }

  update(dt: number, t: number): void {
    const { input } = this.ctx;
    const sim = this.sim;
    this.rig.update(dt);
    this.puffs.update(dt);
    this.snow?.update(dt, t, this.rig.focus);
    this.vfx.update(dt);
    this.abVfx.update(dt, sim.decoy, this.player, sim.ai);
    this.pops.update(dt, this.rig.camera);
    if (this.phase === 'vs') {
      this.player.update(dt, input, this.rig, false);
      this.enemyView.update(sim, dt, t);
      this.queue = { ...NO_INPUT };
      return;
    }
    let gdt = dt * this.slow.step(dt);
    if (this.phase === 'fight' && sim.hitStop > 0) {
      sim.hitStop -= dt;
      gdt = 0; // melee hit-stop: everything freezes for a beat
    }
    const live = this.phase === 'fight';
    this.stampede.update(gdt, this.puffs);
    this.player.update(gdt, input, this.rig, live && !sim.netted && !sim.stampede);
    if (live) {
      const q = this.queue;
      q.mash = input.pressed('attack') || input.pressed('dash') || input.pressed('interact') || input.pressed('ability1') || input.pressed('ability2') || input.pressed('ability3');
      // A netted Santa is not `controlled`, so the Player sends no input:super: the super must still break the net.
      if (input.pressed('super')) q.super = true;
      for (const e of sim.update(gdt, q)) this.onEvent(e);
    }
    this.queue = { ...NO_INPUT };
    this.enemyView.update(sim, gdt, t);
    this.tele.update(sim.ai, sim.blindLeft > 0, t);
    this.santaFlash.set(this.p.health.invulnerable && Math.floor(t * 14) % 2 === 0 ? 0.7 : 0);
    this.drawHud(dt);
    if (this.phase === 'end') this.updateEnd(dt);
  }

  private drawHud(dt: number): void {
    const sim = this.sim, ai = sim.ai, cd = sim.cooldowns, m = this.player.motion;
    this.hud.setHp(sim.enemy.hp);
    this.hud.setPhase(sim.bossPhase);
    this.hud.tick(dt);
    this.hud.setEscape(sim.escapeReady);
    this.hud.setNet(sim.netted);
    const ready = this.phase === 'fight' && sim.spirit.full && !sim.stampede;
    this.hud.setSpirit(sim.spirit.value);
    this.ui.setSuper(sim.spirit.value, ready);
    this.spiritHint.update(ready);
    const showMove = !!ai.move && (ai.state === 'windup' || ai.state === 'active');
    this.hud.setMove(showMove ? ai.move!.name : null, ai.state === 'active', ai.x, 2.6, ai.z, this.rig.camera);
    const slot = (id: string) => ({ remaining: cd.remaining(id), fraction: cd.fraction(id) });
    const st: SlotStates = {
      attack: { remaining: 0, fraction: 0 },
      dash: { remaining: m.dashCooldown, fraction: m.dashCooldown / Math.max(0.01, this.ctx.config.player.dash.cooldown) },
      ability1: slot(this.loadout[0]!), ability2: slot(this.loadout[1]!), ability3: slot(this.loadout[2]!),
    };
    this.ui.update(dt, st, false);
  }

  private readonly slow = new SlowMo();

  private shake(amount: number): void {
    if (this.ctx.settings().reduceShake) return;
    this.rig.kick(amount * this.ctx.config.combat.shakeStrength);
  }

  private health(): void {
    const h = this.p.health;
    this.ctx.bus.emit('player:health', { hp: h.hp, max: h.max });
  }

  private onEvent(e: DuelEvent): void {
    const bus = this.ctx.bus, A = this.cfg.arena, tx = this.cfg.text;
    const sim = this.sim, pl = this.player;
    switch (e.type) {
      case 'swing': {
        const c = this.ctx.config.player.combat.melee;
        this.vfx.swing(pl.x, pl.z, pl.motion.facing, c.range, c.arcDeg, e.combo);
        bus.emit('combat:swing', { combo: e.combo });
        break;
      }
      case 'hit':
        this.pops.show(`-${e.damage}`, e.x, 2.2, e.z, 'dmg');
        bus.emit('combat:hit', { x: e.x, z: e.z, kind: e.kind, targetId: e.target });
        this.puffs.emit(e.x, e.z, e.target === 'santa' ? 6 : 3, 0, 0, 0.7);
        this.shake(e.big ? A.bigHitShake : A.hitShake);
        if (e.target === 'santa') {
          bus.emit('player:damaged', { amount: e.damage, hp: this.p.health.hp, source: e.kind });
          this.health();
        }
        break;
      case 'telegraph':
        bus.emit('duel:telegraph', { move: e.move.name, moveId: e.move.id, kind: e.move.kind });
        break;
      case 'ability':
        bus.emit('ability:used', { id: e.id, cooldown: 0 });
        break;
      case 'denied':
        bus.emit('ability:denied', { id: e.id });
        break;
      case 'shout':
        this.vfx.ring(pl.x, pl.z, ABILITIES.hoHoHo.radius, '#F2C94C', 0.55);
        this.vfx.ring(pl.x, pl.z, ABILITIES.hoHoHo.radius * 0.6, '#D6342E', 0.4);
        this.ui.big(ABILITIES.hoHoHo.text);
        this.shake(ABILITIES.hoHoHo.shake);
        break;
      case 'boom':
        this.vfx.coalPoof(e.x, e.z);
        this.vfx.ring(e.x, e.z, ABILITIES.coalBomb.radius, '#2B2B33', 0.35);
        this.shake(ABILITIES.coalBomb.shake);
        break;
      case 'charge':
        this.puffs.emit(e.x, e.z, 8, 0, 0, 0.8);
        this.shake(ABILITIES.reindeerCharge.shake);
        break;
      case 'decoy':
        this.vfx.ring(e.x, e.z, ABILITIES.giftDecoy.hitRadius, '#F2C94C', 0.4);
        break;
      case 'decoyHit':
        this.pops.show(tx.decoy, e.x, 2.2, e.z);
        this.vfx.coalPoof(e.x, e.z);
        break;
      case 'hook':
        this.abVfx.hook(0.3);
        this.shake(ABILITIES.candyCaneHook.shake);
        if (e.interrupted) this.pops.show(tx.interrupted, e.x, 2.8, e.z);
        break;
      case 'saved':
        this.saved = true;
        this.ui.big(tx.saved, 1.4);
        break;
      case 'blind':
        this.pops.show(tx.blind, sim.ai.x, 2.8, sim.ai.z);
        break;
      case 'glare': {
        this.pops.show(tx.glare, pl.x, 2.6, pl.z);
        // Softer than a full white-out; Reduce Shake dims it further (photosensitivity, BUGS.md B16).
        const alpha = DUELS.timing.glareFlash * (this.ctx.settings().reduceShake ? 0.25 : 1);
        const flash = document.createElement('div');
        flash.style.cssText = `position:fixed;inset:0;background:rgba(232,240,255,${alpha});pointer-events:none;z-index:900;transition:opacity 0.45s ease-out;`;
        this.ctx.ui.el.appendChild(flash);
        requestAnimationFrame(() => (flash.style.opacity = '0'));
        setTimeout(() => flash.remove(), 480);
        break;
      }
      case 'backupZone':
        this.vfx.ring(e.x, e.z, e.r, '#9FF3FF', e.seconds);
        this.pops.show('DRONE ZONE!', e.x, 1.8, e.z);
        break;
      case 'stun':
        this.pops.show(tx.stunned, sim.ai.x, 2.8, sim.ai.z);
        break;
      case 'perfect':
        this.pops.show(this.cfg.spirit.text.perfect, e.x, 2.6, e.z, 'perfect');
        this.slow.start(this.cfg.spirit.dodgeSlow.seconds, this.cfg.spirit.dodgeSlow.scale);
        bus.emit('audio:play', { id: 'counter_pop' });
        break;
      case 'stampede':
        this.stampede.start(pl.x, pl.z, sim.ai.x, sim.ai.z, this.cfg.spirit.hitAt, this.cfg.spirit.cinematicSeconds);
        this.ui.big(this.cfg.spirit.text.shout, this.cfg.spirit.cinematicSeconds);
        if (!this.ctx.settings().reduceShake) this.rig.pulseZoom(JUICE.spotZoom.amount * 2, this.cfg.spirit.hitAt, this.cfg.spirit.cinematicSeconds - this.cfg.spirit.hitAt);
        bus.emit('audio:play', { id: 'duel_whoosh' });
        bus.emit('audio:play', { id: 'elf_chime' });
        break;
      case 'bossPhase':
        this.hud.setPhase(e.phase);
        this.hud.setBark(e.bark, 3.0);
        this.vfx.ring(sim.ai.x, sim.ai.z, 3.5, '#E12D39', 0.6);
        this.shake(A.bigHitShake);
        bus.emit('boss:phase', { phase: e.phase });
        bus.emit('boss:music', { active: true, phase: e.phase });
        break;
      case 'bossBark':
        this.hud.setBark(e.bark, 2.4);
        break;
      case 'pillarStun':
        this.pops.show('PILLAR STUN! 2s', sim.ai.x, 3.0, sim.ai.z);
        this.hud.setBark(e.bark, 2.4);
        this.shake(A.bigHitShake);
        break;
      case 'miss':
        this.pops.show(tx.miss, e.x, 2.2, e.z);
        bus.emit('audio:play', { id: 'whiff', at: { x: e.x, z: e.z } });
        break;
      case 'end':
        this.finish(e.outcome);
        break;
      default:
        break;
    }
  }

  private finish(outcome: DuelOutcome): void {
    this.phase = 'end';
    this.result = outcome;
    this.endT = 0;
    this.hud.setEscape(false);
    this.hud.setNet(false);
    this.health();
    if (outcome === 'win') {
      this.slow.start(this.sim.isBoss ? JUICE.slowMo.bossSeconds : JUICE.slowMo.seconds, JUICE.slowMo.scale);
      this.enemyView.wrap(this.sim.ai.x, this.sim.ai.z);
      this.vfx.ribbonBurst(this.sim.ai.x, this.sim.ai.z);
      this.ui.big(this.sim.isBoss ? 'CONTRACT VOID!' : this.cfg.text.victory, this.cfg.timing.victorySeconds);
      if (this.sim.isBoss) this.ctx.bus.emit('boss:music', { active: false, phase: this.sim.bossPhase });
      this.ctx.bus.emit('combat:defeated', { x: this.sim.ai.x, z: this.sim.ai.z, enemyId: this.p.enemyId });
    } else if (outcome === 'lose') {
      if (this.sim.isBoss) this.ctx.bus.emit('boss:music', { active: false, phase: this.sim.bossPhase });
      this.ui.big(this.cfg.text.defeat, this.cfg.timing.defeatSeconds);
    }
  }

  private updateEnd(dt: number): void {
    const T = this.cfg.timing;
    const total = this.result === 'win' ? T.victorySeconds : this.result === 'lose' ? T.defeatSeconds : 0.05;
    this.endT += dt;
    if (this.endT < total || !this.result) return;
    const outcome = this.result;
    this.result = null;
    this.ctx.bus.emit('duel:end', { outcome, enemyId: this.p.enemyId });
    const result: DuelResult = { outcome, enemyId: this.p.enemyId, saved: this.saved };
    this.p.wipe.cover(() => this.ctx.bus.emit('scene:pop', { result: result as unknown as Record<string, unknown> }));
  }

  exit(): void {
    // Free GPU resources first: the sub-dispose calls below detach objects (enemies, views) that the sweep would miss.
    disposeObject(this.three);
    this.cancelVs?.();
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.ui.dispose();
    this.hud.dispose();
    this.pops.dispose();
    this.vfx.dispose();
    this.abVfx.dispose();
    this.tele.dispose();
    this.enemyView.dispose();
    this.santaFlash.dispose();
    this.snow?.dispose();
    this.puffs.dispose();
    this.three.clear();
  }
}
