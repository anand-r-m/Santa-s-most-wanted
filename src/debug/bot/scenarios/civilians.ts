/** Civilians touching Santa outside: no arrest, no duel (camera dad, YouTuber kid, even a parent put outside). */
import * as THREE from 'three';
import type { Scenario } from '../types';
import type { Driver } from '../driver';
import { expectControl, playFromHome } from '../flows';

export const civilians: Scenario = {
  id: 'civilians',
  name: 'civilians on top of Santa outside never arrest',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    let duels = 0, arrests = 0;
    const offs = [d.g.bus.on('duel:start', () => duels++), d.g.bus.on('player:arrested', () => arrests++)];
    try {
      d.setup.freezeEnemies();
      for (const type of ['camera_dad', 'youtuber_kid', 'parent']) {
        d.step(type);
        const e = d.setup.spawnNearSanta(type);
        const t = d.stopwatch();
        while (t() < 2500) {
          const p = d.exterior!.player;
          e.mover.x = p.x + 0.2;
          e.mover.z = p.z;
          (e.brain as unknown as { state: string }).state = 'chase';
          await d.frame();
        }
        d.expect(arrests === 0 && duels === 0, `${type}: no arrest (${arrests}), no duel (${duels})`);
        e.stunLeft = 1e6;
        e.mover.x += 3;
        (e.brain as unknown as { enter(s: string): void }).enter('return');
      }
    } finally {
      for (const off of offs) off();
    }
    d.setup.calm(true);
    await expectControl(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

/** Pixels of Santa's silhouette in the real picture: draw the scene with and without it and compare. */
function silhouettePixels(d: Driver): number {
  const ext = d.g.scenes.current as unknown as { three: THREE.Scene; camera: THREE.Camera; silhouette: THREE.Mesh[] };
  const r = d.g.ctx.view.renderer, W = 640, H = 360;
  const target = new THREE.WebGLRenderTarget(W, H);
  const shot = (on: boolean) => {
    for (const m of ext.silhouette) m.visible = on;
    r.setRenderTarget(target);
    r.clear();
    r.render(ext.three, ext.camera);
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(target, 0, 0, W, H, px);
    return px;
  };
  const a = shot(true), b = shot(false);
  for (const m of ext.silhouette) m.visible = true;
  r.setRenderTarget(null);
  target.dispose();
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!) > 24) n++;
  return n;
}

export const visibility: Scenario = {
  id: 'visibility',
  name: 'Santa in plain sight and centred at every spawn; a silhouette behind a house',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    for (const id of ['r1_village', 'r2_city', 'r3_kerala', 'r4_pole']) {
      d.step(id);
      if (id !== 'r1_village') {
        d.g.bus.emit('scene:change', { to: 'exterior', params: { level: id } });
        await d.until(() => d.exterior?.level.id === id && d.on('exterior'), 25000, id);
      }
      await d.wait(id === 'r4_pole' ? 8000 : 1500); // R4 first shows Krampus in his yard
      const p = d.exterior!.player;
      const v = new THREE.Vector3(p.x, 0.8, p.z).project((d.g.scenes.current as unknown as { camera: THREE.Camera }).camera);
      const hidden = silhouettePixels(d);
      d.note += `${id}: ${v.x.toFixed(2)},${v.y.toFixed(2)} hidden ${hidden} px; `;
      d.expect(Math.hypot(v.x, v.y) < 0.2, `${id}: Santa in the middle (${v.x.toFixed(2)}, ${v.y.toFixed(2)})`);
      d.expect(hidden < 25, `${id}: Santa not covered at the spawn (${hidden} px)`);
      if (id !== 'r1_village') continue;
      d.setup.freezeEnemies();
      d.setup.calm(true);
      const h = d.exterior!.level.houses.find((x) => x.id === 'h9')!;
      d.setup.placeSanta(h.tile[0] + 1.5, h.tile[1] - 0.6);
      await d.wait(1200);
      const behind = silhouettePixels(d);
      d.note += `behind h9: ${behind} px; `;
      d.expect(behind > 60, `a silhouette behind the house (${behind} px)`);
    }
  },
};
