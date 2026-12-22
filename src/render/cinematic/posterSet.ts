/** Intro beat 2: a snowy pine at night; the WANTED poster slams onto it, then a thick stack of "charges" thumps in below. */
import * as THREE from 'three';
import type { AssetRegistry } from '../../core/assets/registry';
import type { CinematicConfig } from '../../systems/cinematic';
import type { BeatSet } from '../../scenes/cinematic/CinematicScene';
import { seededRng } from '../../core/rng';
import { Snow } from '../particles/snow';
import { Puffs } from '../particles/puffs';
import { ease } from '../../systems/cinematic';
import { lambert, lerp, slab, span } from './kit';

// Same offsets as the poster on the home screen's tree (data/scenes/home.json): the two always match.
const POSTER_AT = new THREE.Vector3(0.1, 1.5, 0.3);

export function buildPosterSet(assets: AssetRegistry, cfg: CinematicConfig, hooks: { kick(a: number): void }, snowCount: number): BeatSet {
  const P = cfg.params;
  const g = new THREE.Group();
  g.name = 'intro-poster';
  g.add(new THREE.HemisphereLight(0x8fa8d8, 0x2e3f78, 1.1));
  const moon = new THREE.DirectionalLight(0xdfe8ff, 1.6);
  moon.position.set(3, 7, 6);
  g.add(moon);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 40), lambert('#C9D6EE'));
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);

  const tree = assets.create('nat_tree_pine_tall_a');
  g.add(tree.root);
  const rng = seededRng('intro-forest');
  const forest = ['hol_tree_snow_a', 'hol_tree_snow_b', 'hol_tree_snow_c'];
  for (let i = 0; i < 16; i++) {
    const t = assets.create(forest[i % forest.length]!);
    const a = (-0.9 + (i / 15) * 1.8) * Math.PI * 0.6;
    const r = 12 + rng() * 8;
    t.root.position.set(Math.sin(a) * r * 1.2, 0, -Math.cos(a) * r * 0.5 - 6);
    t.root.rotation.y = rng() * 6.28;
    t.root.scale.multiplyScalar(1 + rng() * 0.6);
    g.add(t.root);
  }

  const poster = assets.create('wanted_poster');
  poster.root.rotation.y = THREE.MathUtils.degToRad(20);
  poster.root.visible = false;
  g.add(poster.root);
  const stack = new THREE.Group();
  stack.add(slab(0.55, 0.4, 0.14, lambert('#F3F0E6'), 0, 0, 0));
  for (const y of [0.1, 0.2, 0.3]) stack.add(slab(0.57, 0.015, 0.15, lambert('#B9B4A4'), 0, y, 0));
  stack.add(slab(0.6, 0.06, 0.06, lambert('#D6342E'), 0, 0.2, 0.08));
  stack.rotation.y = THREE.MathUtils.degToRad(20);
  stack.visible = false;
  g.add(stack);

  const snow = new Snow(snowCount, 9, 8);
  const puffs = new Puffs(24);
  g.add(snow.points, puffs.mesh);
  const focus = new THREE.Vector3(0, 2, 0);
  const slamAt = P.slamAt ?? 0.55, slamLen = P.slamSeconds ?? 0.26, stackAt = P.stackAt ?? 2.7;
  const far = new THREE.Vector3(0.5, 0.5, 5.2);
  let slammed = false, stacked = false;
  const scale = 1.5;

  return {
    group: g,
    background: new THREE.Color('#0F1630'),
    bloom: 0.3,
    enter: () => {
      slammed = stacked = false;
      poster.root.visible = stack.visible = false;
    },
    update: (local, _k, dt, t) => {
      snow.update(dt, t, focus);
      puffs.update(dt);
      const u = span(local, slamAt, slamLen);
      poster.root.visible = local >= slamAt;
      if (local >= slamAt) {
        const e = ease('in', u);
        poster.root.position.copy(POSTER_AT).addScaledVector(far, 1 - e);
        poster.root.scale.setScalar(scale * lerp(2.6, 1, e));
        const wobble = u >= 1 ? 0.16 * Math.exp(-7 * (local - slamAt - slamLen)) * Math.sin(34 * (local - slamAt - slamLen)) : (1 - e) * 0.7;
        poster.root.rotation.z = wobble;
        if (u >= 1 && !slammed) {
          slammed = true;
          hooks.kick(0.3);
          puffs.emit(POSTER_AT.x, POSTER_AT.z + 0.3, 12, 0, 1, POSTER_AT.y - 0.4);
        }
      }
      stack.visible = local >= stackAt;
      if (stack.visible) {
        const d = ease('in', span(local, stackAt, 0.22));
        stack.position.set(POSTER_AT.x + 0.1, 1.3 + (1 - d) * 1.6, POSTER_AT.z + 0.3);
        if (d >= 1 && !stacked) {
          stacked = true;
          hooks.kick(0.14);
          puffs.emit(POSTER_AT.x, POSTER_AT.z + 0.4, 6, 0, 1, 1.2);
        }
      }
    },
    dispose: () => {
      snow.dispose();
      puffs.dispose();
    },
  };
}
