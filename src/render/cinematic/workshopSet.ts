/** Ending beat 1: the elves' workshop. Santa feeds the G.A.S.T. paperwork (Form 99-X) into the fireplace, the elves cheer, the fire roars. */
import * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../../core/assets/registry';
import type { CinematicConfig } from '../../systems/cinematic';
import type { BeatSet } from '../../scenes/cinematic/CinematicScene';
import { canvasTexture, fitText, TYPEWRITER } from '../procedural/b_text';
import { ease } from '../../systems/cinematic';
import { basic, fitTo, lambert, lerp, plane, slab, Sparks, span } from './kit';

function formTexture(): THREE.Texture | null {
  return canvasTexture('ending-form-99x', 128, 176, (c, w, h) => {
    c.fillStyle = '#F3F0E6';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#F5D90A';
    c.fillRect(0, 0, w, 26);
    c.fillStyle = '#23202B';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitText(c, 'FORM 99-X', w - 16, 22, TYPEWRITER);
    c.fillText('FORM 99-X', w / 2, 13);
    c.fillStyle = '#5B6272';
    for (let y = 44; y < h - 10; y += 14) c.fillRect(14, y, w - 28 - ((y * 7) % 40), 4);
  });
}

export function buildWorkshopSet(assets: AssetRegistry, cfg: CinematicConfig): BeatSet {
  const P = cfg.params;
  const g = new THREE.Group();
  g.name = 'ending-workshop';
  g.add(new THREE.HemisphereLight(0xffc89a, 0x3a1a1a, 1.0));
  const fill = new THREE.DirectionalLight(0xffe3b0, 1.0);
  fill.position.set(1, 4, 6);
  const fire = new THREE.PointLight(0xff7a2f, 16, 12, 2);
  fire.position.set(0, 1.1, -2.2);
  g.add(fill, fire);
  // Brick-red room with a string of lights under the ceiling.
  g.add(slab(12, 0.2, 8, lambert('#7A4A2C'), 0, -0.2, -0.4), slab(12, 4, 0.2, lambert('#8E1F23'), 0, 0, -3.6), slab(0.2, 4, 8, lambert('#8E1F23'), -6, 0, -0.4), slab(0.2, 4, 8, lambert('#8E1F23'), 6, 0, -0.4), slab(12, 0.25, 0.3, lambert('#5A361F'), 0, 3.4, -3.45));
  const bulbs = ['#D6342E', '#F2C94C', '#3F9C5A', '#FFB547'];
  for (let i = 0; i < 17; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), basic(bulbs[i % 4]!));
    b.position.set(-5.6 + i * 0.7, 3.25 - (i % 2) * 0.08, -3.4);
    g.add(b);
  }

  const mantel = assets.create('fireplace');
  fitTo(mantel.root, { width: P.fireplaceWidth ?? 3 });
  mantel.root.position.set(0, 0, -3.15);
  g.add(mantel.root);
  const s = mantel.root.scale.x;
  const mouth = new THREE.Vector3(0, 0.45 * s, -3.15 + 0.1);
  // Extra flames that grow with every sheet burned.
  const flames = new THREE.Group();
  for (const [x, h, c] of [[-0.25, 0.8, '#FF7A2F'], [0.2, 1.0, '#FFB547'], [0, 1.3, '#FF7A2F']] as const) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, h, 5), basic(c, 0.9));
    cone.position.set(x, h / 2, 0);
    flames.add(cone);
  }
  flames.position.copy(mouth).setY(0.12 * s);
  flames.scale.setScalar(0.1);
  g.add(flames);

  const cheer = (inst: ModelInstance, x: number, z: number, rotY: number, h: number): ModelInstance => {
    fitTo(inst.root, { height: h });
    inst.root.position.set(x, 0, z);
    inst.root.rotation.y = rotY;
    inst.play('celebrate');
    g.add(inst.root);
    return inst;
  };
  const santa = cheer(assets.create('santa'), -1.9, -0.4, 0.6, P.santaHeight ?? 1.8);
  const elves = [cheer(assets.create('elf'), 1.8, -0.5, -0.5, P.elfHeight ?? 1.2), cheer(assets.create('elf'), 2.8, 0.7, -0.8, P.elfHeight ?? 1.2), cheer(assets.create('elf'), -3.4, 0.9, 0.7, P.elfHeight ?? 1.2)];

  const n = Math.round(P.sheets ?? 16);
  const tex = formTexture();
  const sheets = Array.from({ length: n }, (_, i) => {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, map: tex, side: THREE.DoubleSide, emissive: 0x000000 });
    const mesh = plane(0.42, 0.58, m, 0, 0, 0);
    mesh.visible = false;
    g.add(mesh);
    return { mesh, m, from: new THREE.Vector3(-1.5 + (i % 3) * 0.1, 1.25 + (i % 4) * 0.04, -0.2), to: new THREE.Vector3(((i * 7) % 5 - 2) * 0.1, mouth.y + 0.05, mouth.z + 0.05), burned: false };
  });
  const sparks = new Sparks(80, 0xffb547, 5);
  g.add(sparks.points);
  let burnedCount = 0;

  return {
    group: g,
    background: new THREE.Color('#2A1212'),
    bloom: 0.45,
    enter: () => {
      burnedCount = 0;
      for (const sh of sheets) sh.burned = false;
    },
    update: (local, _k, dt, t) => {
      santa.update(dt);
      elves.forEach((e, i) => {
        e.update(dt);
        e.root.position.y = Math.abs(Math.sin(t * 5 + i * 1.7)) * 0.16;
      });
      sparks.update(dt);
      (mantel.root.userData.update as ((dt: number, t: number) => void) | undefined)?.(dt, t);
      sheets.forEach((sh, i) => {
        const at = (P.sheetStart ?? 0.2) + i * (P.sheetGap ?? 0.26), len = P.sheetFlight ?? 0.9;
        const u = span(local, at, len);
        sh.mesh.visible = u > 0 && (u < 1 || local < at + len + 0.35);
        if (!sh.mesh.visible) return;
        if (u < 1) {
          sh.mesh.position.lerpVectors(sh.from, sh.to, ease('inOut', u));
          sh.mesh.position.y += Math.sin(u * Math.PI) * 0.9;
          sh.mesh.rotation.set(u * 5 + i, u * 3, u * 4);
        } else {
          // Burning: glows orange and curls away.
          const b = span(local, at + len, 0.35);
          sh.m.emissive.setRGB(b * 1.2, b * 0.4, 0);
          sh.mesh.scale.setScalar(1 - b * 0.9);
          if (!sh.burned) {
            sh.burned = true;
            burnedCount++;
            sparks.emit(sh.to.x, sh.to.y, sh.to.z, 7, 0.9, 2.2);
          }
        }
      });
      const grow = Math.min(1, burnedCount / n);
      flames.scale.setScalar(lerp(0.15, 1, ease('out', grow)) * (1 + Math.sin(t * 12) * 0.05));
      fire.intensity = 16 + grow * 14 + Math.sin(t * 11) * 2;
    },
    dispose: () => sparks.dispose(),
  };
}
