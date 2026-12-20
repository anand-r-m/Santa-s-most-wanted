/** The cabin on the home screen: kit pieces from data, glowing windows, wreath, string lights, door light. */
import * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../core/assets/registry';
import type { HomeConfig } from '../systems/homeConfig';
import { HomeSmoke } from './homeSmoke';

export class HomeCabin {
  readonly root = new THREE.Group();
  readonly smoke: HomeSmoke;
  private bulbs: THREE.InstancedMesh;
  private glowMats: THREE.MeshBasicMaterial[] = [];

  constructor(assets: AssetRegistry, c: HomeConfig, windowColor: string) {
    const cab = c.cabin, u = cab.unit;
    this.root.position.set(...cab.pos);
    const at = (inst: ModelInstance, p: [number, number, number], rotY: number, k = u / 2): void => {
      inst.root.position.set(p[0] * u, p[1] * u, p[2] * u);
      inst.root.rotation.y = THREE.MathUtils.degToRad(rotY);
      inst.root.scale.setScalar(k);
      this.root.add(inst.root);
    };
    for (const p of cab.pieces) at(assets.create(p.model), p.pos, p.rotY);

    // Warm window panes in front of the glass (the pack's atlas can't glow).
    for (const w of cab.windowGlow) {
      const m = new THREE.MeshBasicMaterial({ color: windowColor, transparent: true, opacity: 0.92, fog: false });
      this.glowMats.push(m);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w.size[0] * u, w.size[1] * u), m);
      pane.position.set(w.pos[0] * u, w.pos[1] * u + u * 0.3, w.pos[2] * u);
      this.root.add(pane);
    }
    const dl = cab.doorLight;
    const door = new THREE.PointLight(windowColor, dl.intensity * 2.6, dl.distance, 2);
    door.position.set(dl.pos[0] * u, dl.pos[1] * u, dl.pos[2] * u);
    this.root.add(door);

    const wr = cab.wreath;
    const wreath = assets.create(wr.model);
    wreath.root.position.set(wr.pos[0] * u, wr.pos[1] * u + u * 0.5, wr.pos[2] * u);
    wreath.root.scale.setScalar(wr.scale);
    this.root.add(wreath.root);

    // String lights along the eave: a sagging row of bulbs (one InstancedMesh) on a thin wire.
    const s = cab.stringLights;
    const from = new THREE.Vector3(...s.from).multiplyScalar(u), to = new THREE.Vector3(...s.to).multiplyScalar(u);
    this.bulbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(s.size * u, 0), new THREE.MeshBasicMaterial({ fog: false }), s.count);
    const m4 = new THREE.Matrix4(), col = new THREE.Color(), pts: THREE.Vector3[] = [];
    for (let i = 0; i < s.count; i++) {
      const k = i / (s.count - 1);
      const p = from.clone().lerp(to, k);
      p.y -= Math.sin(k * Math.PI) * s.sag * u;
      pts.push(p);
      m4.makeTranslation(p.x, p.y - 0.05, p.z);
      this.bulbs.setMatrixAt(i, m4);
      this.bulbs.setColorAt(i, col.set(s.colors[i % s.colors.length]!).multiplyScalar(0.85));
    }
    this.root.add(this.bulbs, new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#23202B' })));

    const sm = cab.smoke;
    this.smoke = new HomeSmoke(new THREE.Vector3(sm.pos[0] * u, sm.pos[1] * u, sm.pos[2] * u), sm.count, sm.rise, sm.size, sm.seconds);
    this.root.add(this.smoke.points);
  }

  update(t: number): void {
    this.smoke.update(t);
    // The windows breathe a little, like a fire behind them.
    const f = 0.88 + Math.sin(t * 3.1) * 0.04 + Math.sin(t * 7.3) * 0.03;
    for (const m of this.glowMats) m.opacity = f;
  }

  dispose(): void {
    this.smoke.dispose();
    this.bulbs.dispose();
  }
}
