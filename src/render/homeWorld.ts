/** The 3D scene behind the home menu, built from data/scenes/home.json (cabin, props, trees, sled, poster, Santa, snow). */
import * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../core/assets/registry';
import { instanceModel } from '../world/levelBuilder';
import { treeLayout, type HomeConfig, type PropDef } from '../systems/homeConfig';
import { HomeCabin } from './homeCabin';
import { Snow } from './particles/snow';
import { Puffs } from './particles/puffs';
import { disposeObject } from './renderer';
import type { LightingPreset } from './lighting';

export class HomeWorld {
  readonly root = new THREE.Group();
  readonly santa: ModelInstance;
  private hovered = false;
  private gestureLeft = 0;
  private gestureIn = 3;
  readonly cabin: HomeCabin;
  readonly snow: Snow;
  private puffs = new Puffs(24);
  private sled: ModelInstance;
  private deer: ModelInstance;
  private sledHome = new THREE.Vector3();
  private deerHome = new THREE.Vector3();
  private takeT = -1;
  private hopFrom = new THREE.Vector3();
  private riding = false;
  private finished = false;
  /** 0..1 progress of the sleigh take-off (-1 = not started). Read by the camera. */
  get takeoff(): number {
    return this.takeT < 0 ? 0 : Math.min(1, this.takeT / this.cfg.takeoff.seconds);
  }
  onTakeoffDone: (() => void) | null = null;

  /** Every model id the scene uses (for preload). */
  static modelIds(c: HomeConfig): string[] {
    return [...new Set([
      'santa', c.sled.model, c.sled.reindeer.model, c.poster.tree, c.poster.model, c.cabin.wreath.model,
      ...c.cabin.pieces.map((p) => p.model), ...c.props.map((p) => p.model), ...c.trees.models,
    ])];
  }

  constructor(assets: AssetRegistry, private cfg: HomeConfig, preset: LightingPreset, snowCount: number) {
    const place = (inst: ModelInstance, p: PropDef): ModelInstance => {
      inst.root.position.set(...p.pos);
      inst.root.rotation.y = THREE.MathUtils.degToRad(p.rotY);
      inst.root.scale.multiplyScalar(p.scale);
      this.root.add(inst.root);
      return inst;
    };
    // Ground + path.
    const ground = new THREE.Mesh(new THREE.CircleGeometry(cfg.ground.radius, 48), new THREE.MeshLambertMaterial({ color: cfg.ground.color }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    const pa = cfg.ground.path;
    const len = Math.hypot(pa.to[0] - pa.from[0], pa.to[1] - pa.from[1]);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(pa.width, len), new THREE.MeshLambertMaterial({ color: pa.color }));
    path.rotation.x = -Math.PI / 2;
    path.rotation.z = Math.atan2(pa.to[0] - pa.from[0], pa.to[1] - pa.from[1]) + Math.PI;
    path.position.set((pa.from[0] + pa.to[0]) / 2, 0.02, (pa.from[1] + pa.to[1]) / 2);
    path.receiveShadow = true;
    this.root.add(ground, path);

    this.cabin = new HomeCabin(assets, cfg, preset.window.color);
    this.root.add(this.cabin.root);

    for (const p of cfg.props) {
      place(assets.create(p.model), p);
      // A warm pool of light under each lantern.
      if (p.model.includes('lantern')) this.root.add(this.pool(p.pos[0], p.pos[2], 2.6, preset.window.color));
    }
    this.root.add(this.pool(cfg.cabin.pos[0], cfg.cabin.unit * 0.9, cfg.cabin.unit * 1.1, preset.window.color));

    // Sleigh + a reindeer.
    this.sled = place(assets.create(cfg.sled.model), cfg.sled);
    this.deer = place(assets.create(cfg.sled.reindeer.model), cfg.sled.reindeer);
    this.sledHome.copy(this.sled.root.position);
    this.deerHome.copy(this.deer.root.position);

    // The WANTED poster, nailed to a pine.
    const ps = cfg.poster;
    place(assets.create(ps.tree), { model: ps.tree, pos: ps.pos, rotY: 0, scale: ps.treeScale });
    const poster = assets.create(ps.model);
    poster.root.position.set(ps.pos[0] + ps.offset[0], ps.offset[1], ps.pos[2] + ps.offset[2]);
    poster.root.rotation.y = THREE.MathUtils.degToRad(ps.rotY);
    poster.root.scale.setScalar(ps.scale);
    this.root.add(poster.root);

    // Background trees: one InstancedMesh set per model.
    const byModel = new Map<string, THREE.Matrix4[]>();
    const q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const t of treeLayout(cfg.trees)) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(t.x, 0, t.z), q.setFromAxisAngle(up, THREE.MathUtils.degToRad(t.rotY)), s.setScalar(t.scale));
      (byModel.get(t.model) ?? byModel.set(t.model, []).get(t.model)!).push(m);
    }
    const forest = new THREE.Group();
    for (const [id, list] of byModel) instanceModel(assets.create(id), list, forest);
    this.root.add(forest);

    this.santa = assets.create('santa');
    this.santa.root.position.set(...cfg.santa.pos);
    this.santa.root.rotation.y = THREE.MathUtils.degToRad(cfg.santa.rotY);
    this.santa.root.scale.multiplyScalar(cfg.santa.scale);
    this.santa.play('idle');
    this.root.add(this.santa.root, this.puffs.mesh);

    this.snow = new Snow(snowCount, 24, 16);
    this.root.add(this.snow.points);
  }

  private pool(x: number, z: number, r: number, color: string): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.05, z);
    return m;
  }

  /** Small wave while the Play button is hovered / pressed. */
  wave(on: boolean): void {
    if (this.riding) return;
    this.hovered = on;
    this.gestureLeft = 0;
    this.gestureIn = 4 + Math.random() * 4;
    this.santa.play(on ? 'celebrate' : 'idle');
  }

  /** Idle with an occasional little gesture (a short wave every 6–10 s) so the hero never looks frozen. */
  private gesture(dt: number): void {
    if (this.hovered || this.riding || this.takeT >= 0) return;
    if (this.gestureLeft > 0) {
      this.gestureLeft -= dt;
      if (this.gestureLeft <= 0) this.santa.play('idle');
    } else if ((this.gestureIn -= dt) <= 0) {
      this.gestureLeft = 1.3;
      this.gestureIn = 6 + Math.random() * 4;
      this.santa.play('celebrate');
    }
  }

  /** Santa hops on the sleigh and it flies off. `onTakeoffDone` fires at the end. */
  startTakeoff(): void {
    if (this.takeT >= 0) return;
    this.takeT = 0;
    this.hopFrom.copy(this.santa.root.position);
    this.santa.play('celebrate');
    this.puffs.emit(this.sledHome.x, this.sledHome.z, 10, 0, 0, 1);
  }

  update(dt: number, t: number, focus: THREE.Vector3): void {
    this.gesture(dt);
    this.santa.update(dt);
    this.cabin.update(t);
    this.snow.update(dt, t, focus);
    this.puffs.update(dt);
    if (this.takeT < 0 || this.finished) return;
    const T = this.cfg.takeoff, hop = 0.3;
    this.takeT += dt;
    const k = this.takeT / T.seconds;
    if (k < hop) {
      // Santa runs and jumps onto the sleigh.
      const h = k / hop, up = Math.sin(h * Math.PI) * 1.2;
      this.santa.root.position.set(
        THREE.MathUtils.lerp(this.hopFrom.x, this.sledHome.x, h), THREE.MathUtils.lerp(0, 0.5, h) + up, THREE.MathUtils.lerp(this.hopFrom.z, this.sledHome.z, h));
    } else {
      if (!this.riding) {
        this.riding = true;
        this.sled.root.add(this.santa.root);
        this.santa.root.position.set(0, 0.5 / this.sled.root.scale.y, 0);
        this.santa.root.rotation.y = 0;
        this.santa.root.scale.setScalar(1 / this.sled.root.scale.y);
        this.santa.play('idle');
        this.puffs.emit(this.sledHome.x, this.sledHome.z, 12, 0, 0, 1.2);
      }
      const e = Math.min(1, (k - hop) / (1 - hop)) ** 2;
      const lift = (home: THREE.Vector3, o: THREE.Object3D, lag: number) => {
        const ee = Math.max(0, e - lag) ** 1;
        o.position.set(home.x + T.drift[0] * ee, home.y + T.rise * ee, home.z + T.drift[2] * ee);
      };
      lift(this.sledHome, this.sled.root, 0);
      lift(this.deerHome, this.deer.root, 0.04);
      this.sled.root.rotation.x = -0.45 * e;
    }
    if (k >= 1) {
      this.takeT = T.seconds;
      this.finished = true;
      this.onTakeoffDone?.();
    }
  }

  dispose(): void {
    this.cabin.dispose();
    this.snow.dispose();
    this.puffs.dispose();
    disposeObject(this.root);
    this.root.clear();
  }
}
