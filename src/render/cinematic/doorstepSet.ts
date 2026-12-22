/** Ending beat 3: dawn at Santa's cabin. An envelope drops onto the doormat: NOTICE OF AUDIT, NEXT YEAR. (The card itself is DOM: scenes/EndingScene.ts.) */
import * as THREE from 'three';
import type { AssetRegistry } from '../../core/assets/registry';
import type { CinematicConfig } from '../../systems/cinematic';
import type { BeatSet } from '../../scenes/cinematic/CinematicScene';
import { HomeCabin } from '../homeCabin';
import { Snow } from '../particles/snow';
import { Puffs } from '../particles/puffs';
import { HOME } from '../../systems/homeConfig';
import { seededRng } from '../../core/rng';
import { ease } from '../../systems/cinematic';
import { fitTo, lambert, lerp, slab, span } from './kit';

export const DOORSTEP_MODELS = [...new Set([...HOME.cabin.pieces.map((p) => p.model), HOME.cabin.wreath.model, 'fur_rug_doormat', 'hol_lantern', 'hol_tree_snow_a', 'hol_tree_snow_b'])];

const MAT_Z = 2.25;

export function buildDoorstepSet(assets: AssetRegistry, cfg: CinematicConfig, hooks: { kick(a: number): void }, snowCount: number): BeatSet {
  const P = cfg.params;
  const g = new THREE.Group();
  g.name = 'ending-doorstep';
  g.add(new THREE.HemisphereLight(0xffc8a8, 0x8fa8d8, 1.15));
  const sun = new THREE.DirectionalLight(0xffa860, 1.5);
  sun.position.set(-5, 3, 6);
  g.add(sun);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 40), lambert('#F1E6EE'));
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(2, 14), lambert('#D2C4DC'));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.02, 8);
  g.add(path);

  const cabin = new HomeCabin(assets, HOME, '#FFB547');
  g.add(cabin.root);
  const mat = assets.create('fur_rug_doormat');
  fitTo(mat.root, { width: P.matWidth ?? 1.5 });
  mat.root.position.set(0, 0.03, MAT_Z);
  g.add(mat.root);
  for (const x of [-3.4, 3.4]) {
    const l = assets.create('hol_lantern');
    l.root.position.set(x, 0, 4.5);
    g.add(l.root);
  }
  const rng = seededRng('ending-doorstep');
  for (let i = 0; i < 12; i++) {
    const t = assets.create(i % 2 ? 'hol_tree_snow_a' : 'hol_tree_snow_b');
    const a = (i / 12) * Math.PI * 1.1 + Math.PI * 0.95;
    t.root.position.set(Math.cos(a) * (9 + rng() * 5), 0, Math.sin(a) * (7 + rng() * 4) - 3);
    t.root.scale.multiplyScalar(1.6 + rng());
    g.add(t.root);
  }

  // The envelope: cream paper, a flap line, a red G.A.S.T. seal.
  const env = new THREE.Group();
  env.add(slab(0.52, 0.05, 0.36, lambert('#F3F0E6'), 0, 0, 0), slab(0.5, 0.012, 0.012, lambert('#B9B4A4'), 0, 0.05, -0.04));
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), lambert('#D6342E'));
  seal.position.set(0, 0.06, 0.01);
  env.add(seal);
  env.visible = false;
  g.add(env);

  const snow = new Snow(Math.min(snowCount, 200), 9, 9);
  const puffs = new Puffs(20);
  g.add(snow.points, puffs.mesh);
  const focus = new THREE.Vector3(0, 2, 3);
  const at = P.envelopeAt ?? 0.9, fall = P.envelopeFall ?? 0.9;
  let landed = false;

  return {
    group: g,
    background: new THREE.Color('#E9A7B0'),
    bloom: 0.4,
    enter: () => {
      landed = false;
      env.visible = false;
    },
    update: (local, _k, dt, t) => {
      cabin.update(t);
      snow.update(dt, t, focus);
      puffs.update(dt);
      env.visible = local >= at;
      if (!env.visible) return;
      const u = span(local, at, fall);
      const e = ease('in', u);
      const bounce = u >= 1 ? Math.abs(Math.sin((local - at - fall) * 11)) * 0.14 * Math.exp(-5 * (local - at - fall)) : 0;
      env.position.set(lerp(0.4, 0, e), 0.07 + (1 - e) * 7 + bounce, lerp(MAT_Z - 0.5, MAT_Z, e));
      env.rotation.set((1 - e) * 2.4, (1 - e) * 5 - 0.2, (1 - e) * 1.2);
      if (u >= 1 && !landed) {
        landed = true;
        hooks.kick(0.2);
        puffs.emit(0, MAT_Z, 9, 0, 1, 0.1);
      }
    },
    dispose: () => {
      cabin.dispose();
      snow.dispose();
      puffs.dispose();
    },
  };
}
