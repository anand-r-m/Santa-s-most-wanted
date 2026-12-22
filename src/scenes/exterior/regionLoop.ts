import type * as THREE from 'three';
import { pausableTimeout } from '../../core/pausableTimer';
import type { GameContext } from '../Scene';
import type { Level } from '../../world/levelLoader';
import type { BuiltLevel } from '../../world/levelBuilder';
import type { Player } from '../../entities/player';
import type { LightRig } from '../../render/lighting';
import { DawnSky } from '../../render/dawnSky';
import { DeliverySystem } from '../../systems/deliverySystem';
import { dawnWarmth } from '../../systems/dawnTimer';
import { parseDelivery } from '../../systems/deliveryConfig';
import { ChimneyTrip } from '../../systems/chimneyTrip';
import { GiftLedger } from '../../systems/gifts';
import { RunStats, type RegionResult } from '../../systems/runStats';
import { riddleHouseIds } from './riddleLink';
import { INTERIOR } from '../../systems/interiorData';
import { ChimneyTripView } from './chimneyTripView';
import { markerSites, TargetMarkers } from '../../entities/targetMarkers';
import { mountHud, type Hud } from '../../ui/hud';
import { mountPrompt } from '../../ui/prompt';
import { mountRegionCards } from '../../ui/regionCards';
import { OffscreenArrows } from '../../ui/offscreenArrows';
import deliveryJson from '../../data/delivery.json';

const config = parseDelivery(deliveryJson);

/**
 * Everything the exterior needs for the delivery loop: system, markers, chimney trip, dawn sky, HUD,
 * prompt, off-screen arrows and the end cards. The scene only constructs it and calls update().
 */
export class RegionLoop {
  readonly system: DeliverySystem;
  readonly hud: Hud;
  /** What each kid got (right or wrong), for the dawn summary (M8). */
  readonly gifts: GiftLedger;
  /** Spotted / woken / duels won, for the dawn summary. */
  readonly stats: RunStats;
  private doneTimer: (() => void) | null = null;
  private markers: TargetMarkers;
  readonly trip: ChimneyTrip;
  private tripView: ChimneyTripView;
  private sky: DawnSky;
  private arrows: OffscreenArrows;
  private skyOverride: number | null = null;
  private cleanups: (() => void)[] = [];

  constructor(ctx: GameContext, scene: THREE.Scene, level: Level, built: BuiltLevel, player: Player, lights: LightRig, regionId: string) {
    const cfg = config;
    const targets = level.houses.filter((h) => h.target);
    this.system = new DeliverySystem(
      ctx.bus,
      targets.map((h) => ({ id: h.id, x0: h.tile[0], z0: h.tile[1], x1: h.tile[0] + h.size[0], z1: h.tile[1] + h.size[1] })),
      { range: cfg.interact.range, dawnSeconds: level.dawnSeconds, prompt: cfg.text.prompt, locked: riddleHouseIds(level) },
    );
    this.gifts = new GiftLedger(ctx.bus);
    this.stats = new RunStats(ctx.bus);
    const sites = markerSites(built, targets.map((h) => h.id));
    this.markers = new TargetMarkers(scene, sites, built, ctx.assets, cfg, ctx.config.render.glowMax, ctx.bus);
    this.trip = new ChimneyTrip(ctx.bus, INTERIOR.trip);
    this.tripView = new ChimneyTripView(scene, this.trip, built, player, ctx.ui, INTERIOR.trip.sootColor);
    this.sky = new DawnSky(scene, lights, cfg.dawn.look);
    this.arrows = new OffscreenArrows(ctx.ui, ctx.inputMode, cfg, sites, this.system.state);
    this.hud = mountHud(ctx.ui, ctx.bus, ctx.inputMode, cfg, level.dawnSeconds, this.system.state.total);
    this.cleanups.push(
      mountPrompt(ctx.ui, ctx.bus, ctx.inputMode),
      mountRegionCards(ctx.ui, ctx.bus, ctx.pause, cfg, () => ctx.bus.emit('flow:event', { type: 'retry' })),
      // Last gift delivered: a short beat, then the dawn summary (the flow swaps the scene, so never mid-update).
      ctx.bus.on('region:complete', ({ secondsLeft, delivered, total }) => {
        const result: RegionResult = {
          regionId, delivered, total, secondsLeft, dawnSeconds: level.dawnSeconds, right: this.gifts.correct, gifts: this.gifts.records,
          spotted: this.stats.spotted, woken: this.stats.woken, duelsWon: this.stats.duelsWon, elves: this.stats.elves,
        };
        this.doneTimer = pausableTimeout(() => ctx.bus.emit('flow:event', { type: 'regionDone', result }), 900);
      }),
    );
    const d = ctx.debug;
    if (d) {
      this.cleanups.push(
        d.info('gifts', () => (this.gifts.records.map((r) => `${r.houseId}: ${r.correct ? 'right' : 'WRONG'}`).join(' · ') || '-')),
        d.info('dawn', () => `${this.system.dawn.secondsLeft.toFixed(0)} s · ${this.system.status} · ${this.system.state.remaining}/${this.system.state.total} left`),
        d.slider('dawn 0→1', (v) => (this.skyOverride = v)),
        d.button('sky: auto', () => (this.skyOverride = null)),
        d.button('+10 s', () => (this.system.dawn.secondsLeft = Math.min(this.system.dawn.total, this.system.dawn.secondsLeft + 10))),
        d.button('dawn -50 s', () => (this.system.dawn.secondsLeft = Math.max(0.5, this.system.dawn.secondsLeft - 50))),
        d.button('dawn → 61 s', () => (this.system.dawn.secondsLeft = 61)),
      );
    }
  }

  /** True while Santa should ignore input (chimney trip, or the region ended). */
  get locked(): boolean {
    return this.system.locked || this.trip.busy;
  }

  /** Another scene is on top: hide the off-screen arrows, ignore E. */
  setSuspended(on: boolean): void {
    this.arrows.setHidden(on);
    this.system.setSuspended(on);
  }

  /** While the interior runs on top: only the dawn clock (and region failure at dawn) keeps going. */
  background(dt: number, player: Player): void {
    this.system.update(dt, player.x, player.z);
  }

  update(dt: number, t: number, player: Player, camera: THREE.Camera): void {
    this.system.update(dt, player.x, player.z);
    this.trip.update(dt);
    this.tripView.update(dt);
    this.markers.update(dt, t);
    this.sky.set(this.skyOverride ?? dawnWarmth(this.system.dawn.secondsLeft, config.dawn.warnSeconds));
    this.arrows.update(camera, player.x, player.z);
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.arrows.dispose();
    this.hud.dispose();
    this.tripView.dispose();
    this.trip.dispose();
    this.markers.dispose();
    this.gifts.dispose();
    this.stats.dispose();
    this.doneTimer?.();
    this.system.dispose();
  }
}
