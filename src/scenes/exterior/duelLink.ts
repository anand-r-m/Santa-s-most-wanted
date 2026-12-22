/**
 * The exterior's side of duels. Owns Santa's cookies (health persists between duels), catches → wipe → pushes the
 * DuelScene, and applies the result when it pops back: win → the enemy is gift-wrapped, Wanted +1, 4 s of
 * invisibility; lose → the arrest screen ("resisting arrest"); escape → 3 s grace and the enemy stunned 4 s.
 * There is no combat outside duels: no attack or ability input is read here.
 */
import * as THREE from 'three';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { Player } from '../../entities/player';
import type { Enemy } from '../../entities/enemies/enemy';
import { HitFlash } from '../../render/hitFlash';
import { DuelLock } from '../../systems/duel/duelRules';
import { PlayerHealth } from '../../systems/combat/health';
import { Wipe } from '../../ui/duelCards';
import { WorldPops } from '../../ui/worldTags';
import { DUELS, ABILITIES, type DuelParams, type DuelResult } from '../DuelScene';
import { enemyType } from '../../entities/enemies/spawn';
import { ENEMIES, type StealthLoop } from './stealthLoop';

export class DuelLink {
  readonly health: PlayerHealth;
  private wipe: Wipe;
  private pops: WorldPops;
  private santaFlash: HitFlash;
  private lock = new DuelLock();
  private active: Enemy | null = null;
  /** Diplomatic Immunity: duels it can still save in this region attempt. */
  private savesLeft: number;
  private cleanups: (() => void)[] = [];

  constructor(private ctx: GameContext, private level: Level, private player: Player, private stealth: StealthLoop, hp: number, invuln: number) {
    this.health = new PlayerHealth(hp, invuln);
    this.savesLeft = ctx.progress.mods.getInt('duel.saves', 0);
    this.wipe = new Wipe(ctx.ui, DUELS.timing.wipeSeconds);
    this.pops = new WorldPops(ctx.ui);
    this.santaFlash = new HitFlash(player.root);
    stealth.onCatch = (e) => this.start(e);
    this.cleanups.push(
      // Milk & cookies indoors: the interior scene emits it, this owns health.
      ctx.bus.on('player:healed', ({ amount }) => {
        if (this.health.heal(amount) > 0) this.announce();
      }),
    );
    this.announce();
    if (ctx.debug) this.mountDebug(ctx.debug);
  }

  private announce(): void {
    this.ctx.bus.emit('player:health', { hp: this.health.hp, max: this.health.max });
  }

  /** A duelling enemy caught Santa: swirl wipe, then the duel scene on top. Only one duel at a time. */
  start(e: Enemy): void {
    if (!e.type.duel || !this.lock.begin(e.id)) return;
    this.active = e;
    const duel = e.type.duel;
    this.wipe.cover(() => {
      const params: DuelParams = { enemyId: e.id, duelId: duel, levelId: this.level.id, lighting: this.level.lighting, health: this.health, saves: this.savesLeft, wipe: this.wipe };
      this.ctx.bus.emit('scene:push', { to: 'duel', params: params as unknown as Record<string, unknown> });
    });
  }

  /** Start the Krampus boss duel using this DuelLink's real swirl wipe and cookie pool. False if a duel is already running. */
  startBoss(): boolean {
    if (!this.lock.begin('krampus')) return false;
    this.stealth.holdForDuel();
    this.active = null;
    this.health.refill();
    this.announce();
    this.wipe.cover(() => {
      const params: DuelParams = {
        enemyId: 'krampus',
        duelId: 'krampus',
        levelId: this.level.id,
        lighting: this.level.lighting,
        health: this.health,
        saves: 0,
        wipe: this.wipe,
      };
      this.ctx.bus.emit('boss:music', { active: true, phase: 1 });
      this.ctx.bus.emit('scene:push', { to: 'duel', params: params as unknown as Record<string, unknown> });
    });
    return true;
  }

  /** The duel scene popped. */
  onResult(r: Record<string, unknown> | undefined): void {
    const e = this.active;
    this.active = null;
    this.lock.end();
    this.stealth.endDuel();
    this.wipe.uncover();
    const res = r as unknown as DuelResult | undefined;
    if (!e || !res) return;
    const T = DUELS.timing;
    if (res.saved) {
      this.savesLeft = Math.max(0, this.savesLeft - 1);
      this.pops.show(DUELS.text.saved, this.player.x, 2.6, this.player.z);
    }
    this.announce();
    if (res.outcome === 'win') {
      e.wrap();
      this.stealth.graceLeft = this.ctx.progress.mods.get('duel.grace', T.winGraceSeconds);
      this.ctx.bus.emit('wanted:add', { amount: T.winWanted, source: 'duel' });
    } else if (res.outcome === 'escape') {
      e.stunLeft = T.escapeStunSeconds;
      this.stealth.graceLeft = T.escapeGraceSeconds;
    } else this.stealth.arrestResisting(e);
  }

  update(dt: number, t: number, camera: THREE.Camera): void {
    this.health.update(dt);
    const grace = this.stealth.graceLeft;
    // Santa blinks while the grace period lasts (he is invisible to enemies).
    this.santaFlash.set(grace > 0 && Math.floor(t * 6) % 2 === 0 ? 0.45 : 0);
    const w = this.stealth.enemies.find((q) => q.wrapped?.takeMmph());
    if (w) this.pops.show(ABILITIES.text.mmph, w.x, 1.2, w.z);
    this.pops.update(dt, camera);
  }

  private mountDebug(d: NonNullable<GameContext['debug']>): void {
    const duelNow = (typeId: string) => {
      const t = enemyType(ENEMIES, typeId, 'debug duel');
      const m = this.player.motion;
      const e = this.stealth.spawn(typeId, m.x + Math.sin(m.facing) * 2.5, m.z + Math.cos(m.facing) * 2.5);
      if (t.duel) this.start(e);
    };
    this.cleanups.push(
      d.info('cookies', () => `${this.health.hp}/${this.health.max}${this.health.god ? ' · GOD' : ''}${this.stealth.graceLeft > 0 ? ` · grace ${this.stealth.graceLeft.toFixed(1)}` : ''}`),
      d.button('duel: tax agent', () => duelNow('tax_agent')),
      d.button('duel: security guard', () => duelNow('security_guard')),
      d.button('duel: elite agent', () => duelNow('elite_agent')),
      d.button('god mode', () => (this.health.god = !this.health.god)),
      d.button('refill cookies', () => {
        this.health.refill();
        this.announce();
      }),
    );
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.stealth.onCatch = null;
    this.santaFlash.dispose();
    this.pops.dispose();
    this.wipe.dispose();
  }
}
