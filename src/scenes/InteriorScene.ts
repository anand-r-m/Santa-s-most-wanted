import * as THREE from 'three';
import type { GameContext, Scene } from './Scene';
import { disposeObject } from '../render/renderer';
import { CameraRig } from '../render/cameraRig';
import { applyLighting, parseLighting } from '../render/lighting';
import { Puffs } from '../render/particles/puffs';
import { Player } from '../entities/player';
import { modPlayerConfig } from '../entities/playerConfig';
import { seededRng } from '../core/rng';
import { pickTemplate, planRoom, type RoomPlan } from '../world/roomPlan';
import { InteriorFlow } from '../systems/interiorFlow';
import { InteriorCamera } from './interior/interiorCamera';
import { ObjectiveArrow } from '../ui/interiorArrows';
import { mountPeekButton } from '../ui/peekButton';
import { pickLetter, regionOfLevel, type Letter } from '../systems/letters';
import { pickerGifts, type Gift } from '../systems/gifts';
import { mountObjectives } from '../ui/objectives';
import { INTERIOR } from '../systems/interiorData';
import { buildInterior, updateLights, type BuiltInterior } from './interior/interiorBuilder';
import { InteriorStealth } from './interior/interiorStealth';
import { InteriorProps } from './interior/interiorProps';
import { ApartmentHazardsView } from './interior/apartmentHazardsView';
import { mountInteriorDebug } from './interior/interiorDebug';
import { InteriorModals } from './interior/interiorModals';
import { SantaPose } from './interior/santaPose';
import { ROOMS } from './interior/rooms';
import { WakeMeterUi, WorldPops, mountHintToast } from '../ui/worldTags';
import { createGrandpaWake, grandpaTalkWake } from '../systems/grandpaWake';
import type { WakeMeter } from '../systems/wakeMeter';
import { setFade } from '../ui/fade';
import lightingJson from '../data/lighting.json';

type Spot = 'gift' | 'cookies' | 'exit' | 'letter';

/** What the exterior passes on scene:push. */
export interface InteriorParams {
  houseId: string;
  levelId: string;
  levelName: string;
  room?: string;
  /** Tutorial-easy house. */
  easy?: boolean;
  nightProgress: () => number;
}

/**
 * Inside a house (dollhouse cut-away): Santa drops in at the fireplace, sneaks to the tree, places the
 * gift, and climbs back out. The exterior stays suspended underneath (its dawn timer keeps running and
 * its HUD stays on screen). Pops itself on interior:exit.
 */
export class InteriorScene implements Scene {
  readonly id = 'interior' as const;
  readonly three = new THREE.Scene();
  private rig!: CameraRig;
  private ctx!: GameContext;
  private p!: InteriorParams;
  private plan!: RoomPlan;
  private built!: BuiltInterior;
  private player!: Player;
  private puffs!: Puffs;
  private flow!: InteriorFlow;
  private stealth!: InteriorStealth;
  private props!: InteriorProps;
  private hazards: ApartmentHazardsView | null = null;
  private wakeUi!: WakeMeterUi;
  private grandpaWake: WakeMeter | null = null;
  private grandpaUi: WakeMeterUi | null = null;
  private grandpaPos: { x: number; z: number } | null = null;
  private grandpaCooldown = 0;
  private pops!: WorldPops;
  private hint!: ReturnType<typeof mountHintToast>;
  private objectives!: ReturnType<typeof mountObjectives>;
  private modals!: InteriorModals;
  private hp = { hp: 5, max: 5 };
  private letter!: Letter;
  private objective = '';
  private nag = 0;
  private hiddenIn: string | null = null;
  private cam!: InteriorCamera;
  private arrow!: ObjectiveArrow;
  private prevTone: THREE.ToneMapping = THREE.NoToneMapping;
  private debugView: ReturnType<typeof mountInteriorDebug> | null = null;
  private spawn = { x: 0, z: 0 };
  private pose!: SantaPose;
  private spot: Spot | null = null;
  private cookiesEaten = false;
  private cleanups: (() => void)[] = [];

  get camera(): THREE.Camera {
    return this.rig.camera;
  }

  async enter(ctx: GameContext, params?: Record<string, unknown>): Promise<void> {
    this.ctx = ctx;
    const p = params as Partial<InteriorParams> | undefined;
    if (!p || typeof p.houseId !== 'string' || typeof p.levelId !== 'string') throw new Error('InteriorScene needs { houseId, levelId } params');
    this.p = { houseId: p.houseId, levelId: p.levelId, levelName: p.levelName ?? p.levelId, room: p.room, easy: p.easy, nightProgress: p.nightProgress ?? (() => 0.5) };
    const seed = `${p.levelId}:${p.houseId}`;
    const C = INTERIOR;
    this.plan = planRoom(pickTemplate(ROOMS, p.room, seed, C.defaultRoom), seed, p.easy ? C.easy : undefined);
    const t = this.plan.template;
    const preset = parseLighting(lightingJson).interior!;
    this.letter = pickLetter(seed, regionOfLevel(p.levelId));
    await ctx.assets.preload([
      t.fireplace.model, t.tree.model, t.bed.model, ...this.plan.furniture.map((f) => f.model), ...this.plan.toys.map((x) => x.model),
      ...(t.cats.length ? ['house_cat'] : []), ...(t.speakers.length ? ['smart_speaker'] : []),
      ...(t.grandpa ? ['grandpa', 'easy_chair'] : []),
      t.plumCake ? 'plum_cake' : 'milk_cookies',
      'santa', 'kid_sleeping', 'parent', C.gift.model,
    ]);
    this.rig = new CameraRig({ ...ctx.config.camera, zoom: C.camera.zoom }, ctx.mobile);
    this.cam = new InteriorCamera(ctx, this.rig, this.plan.template);
    this.cleanups.push(ctx.view.onResize((w, h) => this.cam.resize(w, h)), () => this.cam.dispose());
    this.prevTone = ctx.view.renderer.toneMapping;
    if (preset.toneMapping === 'neutral') ctx.view.renderer.toneMapping = THREE.NeutralToneMapping;
    ctx.post.setBloomStrength(C.render.bloomStrength);
    applyLighting(this.three, preset, { camDistance: this.rig.distance, shadows: false, shadowMapSize: ctx.config.render.shadowMapSize });
    this.built = buildInterior(this.plan, C, ctx.assets, preset.exposure, preset.moon.dir, ctx.config.camera);
    this.three.add(this.built.root);
    this.spawn = { x: t.spawn[0] + 0.5, z: t.spawn[1] + 0.5 };
    this.puffs = new Puffs();
    this.three.add(this.puffs.mesh);
    this.player = new Player(modPlayerConfig(ctx.config.player, ctx.progress.mods), this.plan.grid, ctx.assets, ctx.bus, this.puffs, this.spawn.x, this.spawn.z);
    this.player.tiptoeFraction = C.player.tiptoeFraction;
    this.three.add(this.player.root);
    // Enter on the whole house (centred), then zoom in to Santa (skipped by moving / tapping).
    this.cam.start();
    this.rig.snap(t.w / 2, t.h / 2);
    this.arrow = new ObjectiveArrow(ctx.ui, ctx.inputMode, C.arrows.size, C.arrows.unit, C.arrows.insetDesktop, C.arrows.insetTouch);
    this.cleanups.push(mountPeekButton(ctx.ui, ctx.input, ctx.inputMode, C.text.peek));
    this.flow = new InteriorFlow(ctx.bus, p.houseId, C.flow);
    this.pose = new SantaPose(this.flow, this.player, this.built.fire, this.spawn, C.flow.dropHeight, (x, z, y) => this.props.soot.emit(x, z, 12, 0, 0, y));
    const bed = this.built.bed;
    this.stealth = new InteriorStealth(ctx, this.three, this.plan, C, { ...this.p, tiptoeSpeed: ctx.config.player.runSpeed * C.player.tiptoeFraction, bed: { x: bed.x, y: 0.5, z: bed.z, rotY: bed.rotY }, wakeMul: p.easy ? C.easy.wakeMul : 1 }, seededRng(`${seed}:ai`));
    this.props = new InteriorProps(this.three, this.built, this.plan, C, ctx.assets, this.spawn);
    this.wakeUi = new WakeMeterUi(ctx.ui, C.text.wake);
    if (t.grandpa) {
      const gx = t.grandpa[0] + 0.5;
      const gz = t.grandpa[1] + 0.5;
      this.grandpaPos = { x: gx, z: gz };
      this.grandpaWake = createGrandpaWake(gx, gz);
      this.grandpaUi = new WakeMeterUi(ctx.ui, C.text.wake);
      const gm = ctx.assets.create('grandpa');
      gm.root.position.set(gx, 0.08, gz);
      gm.root.rotation.y = Math.PI;
      this.three.add(gm.root);
    }
    this.pops = new WorldPops(ctx.ui);
    if (t.cats.length > 0 || t.speakers.length > 0) {
      this.hazards = new ApartmentHazardsView(ctx.bus, t, ctx.assets, this.pops, (x, z) => this.plan.grid.isSolid(x, z));
      this.three.add(this.hazards.root);
    }
    this.hint = mountHintToast(ctx.ui);
    this.objectives = mountObjectives(ctx.ui, C.text.objectives);
    this.modals = new InteriorModals(ctx, C, {
      houseId: p.houseId, letter: this.letter, gifts: pickerGifts(this.letter, seed), seed, bed: { x: bed.x, z: bed.z },
      onGift: (g) => this.placeGift(g),
    }, this.stealth, this.pops);
    if (!ctx.tutorial.wants('tiptoe')) this.hint.show(ctx.inputMode.kind === 'touch' ? C.text.hintTouch : C.text.hintKeys, 5);
    const bus = ctx.bus;
    this.cleanups.push(
      bus.on('input:interact', () => this.interact()),
      bus.on('interior:kidWoke', () => this.modals.kidWoke()),
      bus.on('player:health', (h) => (this.hp = h)),
      bus.on('interior:giftPlaced', () => {
        this.props.giftLanded();
        if (!ctx.tutorial.wants('exit')) this.hint.show(C.text.exitReady, 3);
      }),
      bus.on('interior:exit', ({ houseId }) => bus.emit('scene:pop', { result: { houseId } })),
    );
    setFade(ctx.ui, 1);
    if (ctx.debug) {
      this.debugView = mountInteriorDebug(ctx.debug, bus, this.three, this.stealth, this.flow, this.player, { template: t.id, seed, drop: this.built.drop }, this.modals);
    }
  }

  /** The closest usable thing in range, if Santa can use it now. */
  private nearest(): Spot | null {
    const { x, z } = this.player, r = INTERIOR.interact.range;
    const d = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z);
    const cands: [Spot, number][] = [];
    if (this.flow.canReadLetter) cands.push(['letter', d(this.plan.letter)]);
    if (this.flow.canPlaceGift) cands.push(['gift', d(this.built.drop)]);
    if (this.flow.exitActive) cands.push(['exit', d(this.spawn)]);
    const c = this.plan.cookies;
    if (c && !this.cookiesEaten) cands.push(['cookies', d(c)]);
    const ok = cands.filter(([, dist]) => dist <= r).sort((a, b) => a[1] - b[1]);
    return ok[0]?.[0] ?? null;
  }

  private setSpot(s: Spot | null): void {
    if (s === this.spot) return;
    this.spot = s;
    this.ctx.bus.emit('interact:prompt', s ? (s === 'cookies' && this.plan.template.plumCake ? { label: 'Plum cake', key: 'E' } : { ...INTERIOR.text.prompts[s] }) : null);
  }

  private interact(): void {
    if (!this.flow.controllable || this.stealth.locked || !this.spot) return;
    const bus = this.ctx.bus;
    if (this.spot === 'letter' && this.flow.readLetter()) {
      this.props.letterRead();
      this.modals.openLetter();
      bus.emit('interior:letterRead', { houseId: this.p.houseId, letterId: this.letter.id });
    } else if (this.spot === 'gift' && this.flow.canPlaceGift) {
      this.modals.openPicker();
    } else if (this.spot === 'cookies') {
      this.cookiesEaten = true;
      const c = this.plan.cookies!;
      bus.emit('player:healed', { amount: this.ctx.progress.mods.getInt('heal.cookies', INTERIOR.cookies.heal), source: 'milk_cookies' });
      this.props.eatCookies();
      const T = INTERIOR.text, full = this.hp.hp >= this.hp.max;
      const joke = this.plan.template.plumCake ? 'Ammamma’s plum cake! Respect.' : T.cookiePops[Math.floor(Math.random() * T.cookiePops.length)]!;
      this.pops.show(`${joke} ${full ? '' : `(${T.cookieHeal})`}`.trim(), c.x, c.y + 0.5, c.z);
    } else if (this.spot === 'exit' && this.flow.climb()) {
      this.pose.startClimb();
    }
    this.setSpot(null);
  }

  /** The gift is chosen at the tree: record it (right or wrong, no penalty) and put it down. */
  private placeGift(g: Gift): void {
    const pl = this.player, dr = this.built.drop;
    if (!this.flow.placeGift()) return;
    this.modals.recordGift(g);
    pl.motion.facing = Math.atan2(dr.x - pl.x, dr.z - pl.z);
    this.props.startPlace(pl.x, pl.z);
  }

  /** What the edge arrow points at: the letter, then the tree, then the fireplace. */
  private objectiveTarget(): { x: number; y: number; z: number } | null {
    if (this.flow.phase !== 'sneak' && this.flow.phase !== 'ready') return null;
    if (!this.flow.letterRead) return { ...this.plan.letter, y: this.plan.letter.y + 0.3 };
    if (!this.flow.giftPlaced) return { x: this.built.drop.x, y: 0.5, z: this.built.drop.z };
    return { x: this.built.fire.x, y: 0.8, z: this.built.fire.z };
  }

  /** Objective chain, the "Hidden" pop, and the nudge when Santa reaches the tree without the letter. */
  private updateGuidance(dt: number): void {
    const f = this.flow, st = this.stealth, T = INTERIOR.text;
    if (f.objective !== this.objective) {
      this.objective = f.objective;
      this.objectives.set(f.objective);
    }
    if (st.hiddenIn !== this.hiddenIn) {
      this.hiddenIn = st.hiddenIn;
      this.props.setHidden(st.hiddenIn);
      if (st.hiddenIn) this.pops.show(T.hidden, this.player.x, 1.7, this.player.z);
    }
    this.nag = Math.max(0, this.nag - dt);
    const d = this.built.drop;
    if (f.phase === 'sneak' && !f.letterRead && this.nag <= 0 && Math.hypot(d.x - this.player.x, d.z - this.player.z) <= INTERIOR.interact.range) {
      this.nag = 6;
      this.hint.show(T.letterFirst, 3);
    }
  }

  /** The world: Santa, the parent, noise, the kid. Frozen while a modal (letter, gift picker, dialogue) is open. */
  private simulate(dt: number, t: number): void {
    const f = this.flow, st = this.stealth;
    f.update(dt);
    const controlled = f.controllable && !st.locked;
    this.player.update(dt, this.ctx.input, this.rig, controlled);
    this.pose.update();
    this.puffs.update(dt);
    const inRoom = f.phase === 'sneak' || f.phase === 'placing' || f.phase === 'ready';
    st.update(dt, t, this.player, this.rig.camera, inRoom);
    this.hazards?.update(dt, t, this.player.x, this.player.z, inRoom && controlled);
    if (st.locked && f.phase !== 'caught') f.caught();
    for (const n of st.heard) {
      if (n.source !== 'toy') continue;
      const toy = this.plan.toys.find((x) => x.x === n.x && x.z === n.z);
      if (toy) this.props.squeak(toy.id);
    }
    this.grandpaCooldown = Math.max(0, this.grandpaCooldown - dt);
    if (this.grandpaWake && this.grandpaPos && inRoom) {
      this.grandpaWake.update(dt);
      for (const n of st.heard) {
        if (this.grandpaWake.hear(n)) break;
      }
      if (this.grandpaWake.woke && this.grandpaCooldown <= 0 && !this.modals.active) {
        this.grandpaCooldown = 6;
        const gp = this.grandpaPos;
        this.modals.openGrandpa((outcome) => {
          const fx = grandpaTalkWake(outcome);
          this.grandpaWake?.sleep(fx.resetTo);
          this.pops.show(fx.pop, gp.x, 1.8, gp.z);
          if (fx.wanted > 0) this.ctx.bus.emit('wanted:add', { amount: fx.wanted, source: 'grandpa' });
        });
      }
    }
    this.props.update(dt, t, { px: this.player.x, pz: this.player.z, canPlace: f.canPlaceGift, exitActive: f.exitActive, placeU: f.phase === 'placing' ? f.u : 1 });
    this.updateGuidance(dt);
    this.built.santaLight.position.set(this.player.x, INTERIOR.lights.santa.height, this.player.z);
    this.setSpot(controlled ? this.nearest() : null);
  }

  update(dt: number, t: number): void {
    const f = this.flow, st = this.stealth;
    this.modals.update(dt);
    if (this.modals.active) {
      this.setSpot(null);
      st.idle(dt, this.rig.camera);
    } else this.simulate(dt, t);
    const bed = this.built.bed, w = st.wake;
    this.wakeUi.update(w.value, w.state, bed.x, INTERIOR.wake.markHeight, bed.z, this.rig.camera);
    if (this.grandpaUi && this.grandpaWake && this.grandpaPos) {
      this.grandpaUi.update(this.grandpaWake.value, this.grandpaWake.state, this.grandpaPos.x, 1.65, this.grandpaPos.z, this.rig.camera);
    }
    this.pops.update(dt, this.rig.camera);
    this.cam.update(dt, this.player);
    this.rig.update(dt);
    for (const wf of this.built.wallFades) wf.update(dt, this.player.x, this.player.z);
    this.arrow.update(this.rig.camera, this.objectiveTarget(), this.player.x, this.player.z);
    updateLights(this.built.lights, t);
    for (const a of this.built.animated) a.update(dt);
    for (const u of this.built.updaters) (u.userData.update as (dt: number, t: number) => void)(dt, t);
    this.debugView?.update(dt);
    setFade(this.ctx.ui, f.fade);
  }

  exit(): void {
    // Free GPU resources first: the sub-dispose calls below detach objects (enemies, views) that the sweep would miss.
    disposeObject(this.three);
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.setSpot(null);
    this.debugView?.dispose();
    this.stealth.dispose();
    this.props.dispose();
    this.hazards?.dispose();
    this.hazards = null;
    this.wakeUi.dispose();
    this.grandpaUi?.dispose();
    this.grandpaUi = null;
    this.grandpaWake = null;
    this.pops.dispose();
    this.hint.dispose();
    this.objectives.dispose();
    this.arrow.dispose();
    this.modals.dispose();
    this.ctx.view.renderer.toneMapping = this.prevTone;
    this.ctx.post.setBloomStrength(this.ctx.post.baseBloomStrength);
    this.puffs.dispose();
    this.built.dispose();
    this.three.clear();
  }
}
