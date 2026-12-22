/**
 * Intro beats 3 + 4: inside Santa's cabin. One room, two beats. Beat 3: he reads the poster by the fire, sighs, looks at the sack.
 * Beat 4: the hat flies from the armchair onto his head, he walks over, swings the sack onto his back and turns to the camera.
 */
import * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../../core/assets/registry';
import type { CinematicConfig } from '../../systems/cinematic';
import type { BeatSet } from '../../scenes/cinematic/CinematicScene';
import { ease } from '../../systems/cinematic';
import { Puffs } from '../particles/puffs';
import { basic, fitTo, lambert, lerp, plane, slab, span } from './kit';

const WOOD = '#7A4A2C', WALL = '#5A361F';

function sackMesh(): THREE.Group {
  const g = new THREE.Group();
  const cloth = lambert('#C9A06A');
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), cloth);
  body.scale.set(1, 1.15, 0.95);
  body.position.y = 0.48;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.26, 8), cloth);
  neck.position.y = 0.98;
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 12), lambert('#D6342E'));
  rope.rotation.x = Math.PI / 2;
  rope.position.y = 0.88;
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.28, 8), cloth);
  top.position.y = 1.2;
  top.rotation.z = 0.25;
  g.add(body, neck, rope, top);
  return g;
}

export function buildCabinSets(assets: AssetRegistry, cfg: CinematicConfig, hooks: { kick(a: number): void }): [BeatSet, BeatSet] {
  const P = cfg.params;
  const g = new THREE.Group();
  g.name = 'intro-cabin';
  g.add(new THREE.HemisphereLight(0xffd9a0, 0x3a2a1a, 1.0));
  const fill = new THREE.DirectionalLight(0xffe3b0, 1.1);
  fill.position.set(2, 4, 6);
  const moon = new THREE.DirectionalLight(0x8fa8d8, 0.6);
  moon.position.set(-6, 3, 1);
  const fire = new THREE.PointLight(0xff8a3a, 14, 10, 2);
  fire.position.set(0, 1, -2.1);
  g.add(fill, moon, fire);

  // Room: floor, three walls (the fourth is the camera), a night window on the left.
  g.add(slab(9.2, 0.2, 6.6, lambert(WOOD), 0, -0.2, -0.2), slab(9.2, 3.4, 0.2, lambert(WALL), 0, 0, -3.2), slab(0.2, 3.4, 6.6, lambert(WALL), -4.5, 0, -0.2), slab(0.2, 3.4, 6.6, lambert(WALL), 4.5, 0, -0.2));
  const win = plane(1.8, 1.3, basic('#1E2A55'), -4.39, 1.9, -0.8);
  win.rotation.y = Math.PI / 2;
  const moonDisc = plane(0.4, 0.4, basic('#E8F0FF'), -4.38, 2.1, -0.4);
  moonDisc.rotation.y = Math.PI / 2;
  const frame = slab(0.1, 1.5, 2.0, lambert('#3A2A1A'), -4.43, 1.15, -0.8);
  g.add(frame, win, moonDisc);

  const place = (inst: ModelInstance, x: number, z: number, size: { height?: number; width?: number }, rotY = 0, y = 0): ModelInstance => {
    fitTo(inst.root, size);
    inst.root.position.set(x, y, z);
    inst.root.rotation.y = THREE.MathUtils.degToRad(rotY);
    g.add(inst.root);
    return inst;
  };
  const mantel = place(assets.create('fireplace'), 0, -2.75, { width: 2.8 });
  place(assets.create('fur_rug_round'), 0.3, 0.2, { width: 3.4 }, 0, 0.01);
  place(assets.create('easy_chair'), -2.3, -1.2, { height: 1.15 }, 40);
  place(assets.create('fur_side_table'), 2.9, -2.4, { height: 0.65 });
  place(assets.create('milk_cookies'), 2.9, -2.4, { width: 0.4 }, 0, 0.65);
  const hatProp = place(assets.create('acc_santa_hat'), -2.3, -1.2, { width: 0.5 }, 0, 0.62);

  const sackX = P.sackX ?? 1.6, sackZ = P.sackZ ?? 0.3;
  const sack = sackMesh();
  sack.position.set(sackX, 0, sackZ);
  g.add(sack);
  for (const [id, dx, dz] of [['gift_classic', 0.75, 0.15], ['gift_star', -0.7, 0.4]] as const) place(assets.create(id), sackX + dx, sackZ + dz, { width: 0.4 }, dx * 30);

  const santa = assets.create('santa');
  fitTo(santa.root, { height: P.santaHeight ?? 1.8 });
  santa.root.position.set(0, 0, 0);
  g.add(santa.root);
  const hat = santa.root.getObjectByName('acc_santa_hat');
  const ownSack = santa.root.getObjectByName('acc_sack');
  if (ownSack) ownSack.visible = false;
  const poster = assets.create('wanted_poster');
  fitTo(poster.root, { height: 0.62 });
  poster.root.rotation.x = -0.15;
  g.add(poster.root);
  let posterDrop = 0;
  const puffs = new Puffs(16);
  g.add(puffs.mesh);

  const flame = mantel.root;
  const tickFire = (dt: number, t: number) => {
    (flame.userData.update as ((dt: number, t: number) => void) | undefined)?.(dt, t);
    (flame.children[0]?.userData.update as ((dt: number, t: number) => void) | undefined)?.(dt, t);
    fire.intensity = 14 + Math.sin(t * 11) * 2 + Math.sin(t * 5.3) * 1.5;
  };

  const faceSack = Math.atan2(sackX - 0.1, sackZ + 0.2);
  const start = new THREE.Vector3(0, 0, 0);
  const end = new THREE.Vector3(sackX - 0.15, 0, sackZ + 0.5);
  let sighed = false, grabbed = false, hatDone = false;
  const tmp = new THREE.Vector3();

  const common = { group: g, background: new THREE.Color('#1A1210'), bloom: 0.35 };
  const reading: BeatSet = {
    ...common,
    enter: () => {
      sighed = false;
      posterDrop = 0;
      if (hat) hat.visible = false;
      poster.root.visible = true;
      santa.root.position.copy(start);
      santa.root.rotation.y = 0.45;
      santa.play('idle');
      sack.position.set(sackX, 0, sackZ);
      sack.rotation.set(0, 0, 0);
      sack.scale.setScalar(1);
    },
    update: (local, _k, dt, t) => {
      santa.update(dt);
      puffs.update(dt);
      tickFire(dt, t);
      const sighAt = P.sighAt ?? 3.2;
      if (local >= sighAt && !sighed) {
        sighed = true;
        santa.play('hit', 0.1, true);
        puffs.emit(0.1, 0.6, 7, 0.3, 1, 1.45);
      }
      if (local >= sighAt + 0.9) {
        const k = ease('inOut', span(local, sighAt + 0.9, P.turnSeconds ?? 0.7));
        santa.root.rotation.y = lerp(0.45, faceSack, k);
        posterDrop = k;
        poster.root.rotation.x = lerp(-0.15, -0.5, k);
      }
      // Held at chest height in front of him, lowered when he turns to the sack.
      // Held up beside him (not in front of his face); lowered to his side when he turns to the sack.
      poster.root.position.set(santa.root.position.x - lerp(0.62, 0.62, posterDrop), lerp(0.8, 0.45, posterDrop), santa.root.position.z + 0.35);
      poster.root.rotation.z = lerp(0.12, 0.3, posterDrop);
    },
  };

  const leaving: BeatSet = {
    ...common,
    enter: () => {
      grabbed = hatDone = false;
      poster.root.visible = false;
      if (hat) hat.visible = false;
      hatProp.root.visible = true;
      santa.root.position.copy(start);
      santa.root.rotation.y = faceSack;
      santa.play('idle');
      g.add(sack);
      sack.position.set(sackX, 0, sackZ);
    },
    update: (local, _k, dt, t) => {
      santa.update(dt);
      puffs.update(dt);
      tickFire(dt, t);
      // 1) The hat hops from the armchair onto his head.
      const hf = span(local, P.hatFlyAt ?? 0.2, P.hatFlySeconds ?? 0.55);
      if (!hatDone && hf > 0) {
        const head = new THREE.Vector3(0, (P.santaHeight ?? 1.8) - 0.1, 0).add(santa.root.position);
        hatProp.root.position.set(lerp(-2.3, head.x, hf), lerp(0.62, head.y, hf) + Math.sin(hf * Math.PI) * 0.9, lerp(-1.2, head.z, hf));
        hatProp.root.rotation.y = hf * 9;
        if (hf >= 1) {
          hatDone = true;
          hatProp.root.visible = false;
          if (hat) hat.visible = true;
          hooks.kick(0.05);
          puffs.emit(0, 0, 5, 0, 0, (P.santaHeight ?? 1.8) - 0.1);
        }
      }
      // 2) Walk to the sack, then turn to the camera.
      const walkAt = P.walkAt ?? 0.9, walkLen = P.walkSeconds ?? 1.2, grabAt = P.grabAt ?? 2.2;
      const w = span(local, walkAt, walkLen);
      if (w > 0 && w < 1) santa.play('walk');
      santa.root.position.lerpVectors(start, end, ease('inOut', w));
      if (local < grabAt) santa.root.rotation.y = lerp(faceSack, Math.atan2(end.x - start.x, end.z - start.z), span(local, walkAt - 0.3, 0.3));
      if (w >= 1 && local < grabAt) santa.play('idle');
      // 3) Grab: the sack swings up onto his back.
      if (local >= grabAt && !grabbed) {
        grabbed = true;
        santa.play('celebrate');
        hooks.kick(0.08);
      }
      if (grabbed) {
        const k = ease('out', span(local, grabAt, 0.4));
        tmp.set(0, 0, -0.38);
        tmp.applyAxisAngle(new THREE.Vector3(0, 1, 0), santa.root.rotation.y).add(santa.root.position);
        sack.position.set(lerp(sackX, tmp.x, k), lerp(0, 0.45, k) + Math.sin(k * Math.PI) * 0.5, lerp(sackZ, tmp.z, k));
        sack.rotation.set(0, santa.root.rotation.y, lerp(0, 0.25, k));
        sack.scale.setScalar(lerp(1, 0.8, k));
        santa.root.rotation.y = lerp(Math.atan2(end.x - start.x, end.z - start.z), 0, ease('inOut', span(local, grabAt + 0.2, 0.6)));
      }
    },
  };
  const dispose = () => puffs.dispose();
  return [{ ...reading, dispose }, leaving];
}
