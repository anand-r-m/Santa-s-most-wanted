/**
 * Ending beat 2: sunrise over the North Pole. The sleigh runs across the snow, lifts off and climbs; the camera chases it,
 * then holds while it shrinks into the sun and tilts up to follow it into the sky. The camera is scripted here (the beat has no data shots).
 */
import * as THREE from 'three';
import type { AssetRegistry } from '../../core/assets/registry';
import type { CinematicConfig, Pose } from '../../systems/cinematic';
import type { BeatSet } from '../../scenes/cinematic/CinematicScene';
import { seededRng } from '../../core/rng';
import { ease } from '../../systems/cinematic';
import { Puffs } from '../particles/puffs';
import { basic, fitLength, fitTo, gradientTexture, lambert, lerp, slab, span } from './kit';

const SLEIGH_START = 6, SLEIGH_END = -58, RISE = 22;

export function buildSleighSet(assets: AssetRegistry, cfg: CinematicConfig, beatSeconds: number): BeatSet {
  const P = cfg.params;
  const g = new THREE.Group();
  g.name = 'ending-sleigh';
  g.add(new THREE.HemisphereLight(0xffb98a, 0x8fa8d8, 1.1));
  const sunLight = new THREE.DirectionalLight(0xffa860, 1.7);
  sunLight.position.set(0, 4, -30);
  g.add(sunLight);

  // Sun + glow, far ahead.
  const sunZ = P.sunZ ?? -70;
  for (const [r, o] of [[9, 1], [16, 0.25], [26, 0.12]] as const) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(r, 32), basic('#FFB547', o));
    d.position.set(0, 5, sunZ - (1 - o) * 0.5);
    g.add(d);
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), lambert('#F1E6EE'));
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);
  const snowMat = lambert('#D9E0F0');
  for (const [x, z, r, h] of [[-40, -56, 22, 9], [30, -60, 26, 11], [0, -64, 30, 7], [-12, -50, 14, 5], [58, -48, 20, 8]] as const) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), snowMat);
    hill.position.set(x, h / 2 - 0.3, z);
    g.add(hill);
  }
  // North Pole bits: candy-cane towers, the workshop, a few trees.
  for (const [x, z] of [[-9, -22], [8.5, -30], [-3, -40]] as const) {
    const t = assets.create('candy_cane_tower');
    fitTo(t.root, { height: 10 });
    t.root.position.set(x, 0, z);
    g.add(t.root);
  }
  g.add(slab(9, 4.5, 6, lambert('#7A4A2C'), -15, 0, -14));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7, 3, 4), lambert('#D6342E'));
  roof.rotation.y = Math.PI / 4;
  roof.position.set(-15, 5.9, -14);
  g.add(roof, slab(1.2, 1.2, 0.1, basic('#FFB547'), -15, 1.4, -10.95));
  const rng = seededRng('ending-trees');
  for (let i = 0; i < 14; i++) {
    const t = assets.create(['hol_tree_snow_a', 'hol_tree_snow_b', 'hol_tree_snow_c'][i % 3]!);
    t.root.position.set((rng() - 0.5) * 70, 0, -8 - rng() * 40);
    t.root.scale.multiplyScalar(2 + rng() * 1.5);
    g.add(t.root);
  }

  // The sleigh: sled + two reindeer + Santa, built facing +z, then turned toward the sun.
  const sleigh = new THREE.Group();
  const rotY = P.sleighRotY ?? Math.PI;
  const sled = assets.create('hol_sled');
  fitLength(sled.root, P.sleighLength ?? 2.6);
  sleigh.add(sled.root);
  const seatY = new THREE.Box3().setFromObject(sled.root).getSize(new THREE.Vector3()).y * 0.5;
  const deerLen = P.deerLength ?? 1.5;
  for (const dz of [(P.sleighLength ?? 2.6) / 2 + deerLen * 0.8, (P.sleighLength ?? 2.6) / 2 + deerLen * 2.1]) {
    const d = assets.create('hol_reindeer');
    fitLength(d.root, deerLen);
    d.root.position.z = dz;
    sleigh.add(d.root);
  }
  sleigh.add(slab(0.06, 0.06, (P.sleighLength ?? 2.6) / 2 + deerLen * 2, lambert('#3A2A1A'), 0, 0.5, (P.sleighLength ?? 2.6) / 4 + deerLen));
  const santa = assets.create('santa');
  fitTo(santa.root, { height: 1.35 });
  santa.root.position.set(0, seatY, -0.15);
  santa.play('idle');
  sleigh.add(santa.root);
  sleigh.rotation.y = rotY;
  g.add(sleigh);
  const pitchSign = Math.cos(rotY) < 0 ? 1 : -1;
  const puffs = new Puffs(32);
  g.add(puffs.mesh);

  const sky = gradientTexture([[0, '#1E2A55'], [0.45, '#8E4A8A'], [0.75, '#E0468C'], [1, '#FFB547']]);
  if (sky) sky.repeat.y = 0.6;
  const liftAt = P.liftAt ?? 1.4;
  const camPos = new THREE.Vector3(1.5, 2.4, 16), camLook = new THREE.Vector3(0, 1, 0), frozen = new THREE.Vector3();
  const pos = new THREE.Vector3(0, 0, SLEIGH_START);
  let puffClock = 0, frozenSet = false;

  return {
    group: g,
    background: sky ?? new THREE.Color('#8E4A8A'),
    bloom: 0.55,
    enter: () => {
      camPos.set(1.5, 2.4, 16);
      camLook.set(0, 1, 0);
      frozenSet = false;
    },
    update: (local, _k, dt, t) => {
      santa.update(dt);
      puffs.update(dt);
      const p = Math.pow(local / beatSeconds, 1.45);
      const up = ease('in', span(local, liftAt, beatSeconds - liftAt));
      pos.set(Math.sin(local * 0.9) * 0.4 * up, Math.pow(up, 1.25) * RISE + (local < liftAt ? Math.sin(t * 15) * 0.04 : 0), lerp(SLEIGH_START, SLEIGH_END, p));
      sleigh.position.copy(pos);
      sleigh.rotation.x = pitchSign * 0.38 * Math.min(1, up * 2.2);
      sleigh.rotation.z = Math.sin(t * 1.3) * 0.05;
      puffClock += dt;
      if (local < liftAt + 0.4 && puffClock > 0.08) {
        puffClock = 0;
        puffs.emit(pos.x, pos.z - Math.cos(rotY) * 1.5, 2, 0, 0.4, 0.15);
      }
      // Chase camera: behind and above while it runs; it stops following once it is far up, and just tilts.
      const follow = local < beatSeconds * 0.72;
      if (follow) {
        const target = new THREE.Vector3(pos.x + 1.4, pos.y * 0.55 + 2.5, pos.z + 9.5);
        camPos.lerp(target, 1 - Math.exp(-3 * dt));
        frozen.copy(camPos);
      } else if (!frozenSet) frozenSet = true;
      else camPos.copy(frozen);
      camLook.lerp(new THREE.Vector3(pos.x, pos.y + 0.8, pos.z), 1 - Math.exp(-4 * dt));
    },
    camera: (): Pose => ({ pos: [camPos.x, camPos.y, camPos.z], look: [camLook.x, camLook.y, camLook.z], fov: 42 }),
    dispose: () => {
      puffs.dispose();
      sky?.dispose();
    },
  };
}
