/** Outside: no arrest without a duel, reinforcements appear far away and off screen, every spawn is in plain sight. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadLevel } from '../world/levelLoader';
import { reachFrom, type Tile } from '../world/pathfinding';
import { ENEMIES } from '../scenes/exterior/stealthLoop';
import { ShouterBrain } from '../entities/enemies/cameraDad';
import { CameraRig } from '../render/cameraRig';
import { addSilhouette } from '../render/silhouette';
import { huntersOf, pulseHz } from '../ui/threatArrows';
import settings from '../data/settings.json';
import playerJson from '../data/player.json';
import { catchAction } from './duel/duelRules';
import { EXTERIOR } from './exteriorConfig';
import { reinforcementSpot } from './reinforcements';

const LEVELS = ['r1_village', 'r2_city', 'r3_kerala', 'r4_pole'].map((f) => loadLevel(JSON.parse(readFileSync(resolve(__dirname, `../data/regions/${f}.json`), 'utf8')), f));
const touch = { dist: 0.1, radius: 0.7, santaInvulnerable: false, santaHidden: false, duelRunning: false };

describe('touching Santa outside', () => {
  const AGENTS = ['tax_agent', 'elite_agent', 'security_guard'];
  it.each(Object.values(ENEMIES.types).map((t) => [t.id, t] as const))('%s: a duel or nothing, never an arrest', (id, t) => {
    for (const state of ['patrol', 'suspicious', 'chase', 'film', 'search', 'return', 'cooldown', 'inactive']) {
      const act = catchAction({ duel: t.duel, state, stunned: false, wrapped: false }, touch);
      expect(act, state).toBe(state === 'chase' && AGENTS.includes(id) ? 'duel' : null);
    }
  });

  it('every chaser placed or called outside duels', () => {
    for (const l of LEVELS) for (const type of [...l.spawns.enemies.map((e) => e.type), ...l.wanted.table.map((r) => r.type)]) {
      const t = ENEMIES.types[type]!;
      expect(t.arrests, `${l.id} ${type}`).toBe(false);
      if (t.kind === 'chaser') expect(t.duel, `${l.id} ${type}`).toBeTruthy();
    }
  });

  it('the camera dad stands and shouts, then searches; he adds 1 Wanted', () => {
    const t = ENEMIES.types.camera_dad!;
    expect([t.kind, t.wantedOnSpot]).toEqual(['shouter', 1]);
    const b = new ShouterBrain({ moves: 'responder', timing: t.timing, home: { x: 0, z: 0 }, facing: 0, waypoints: [] });
    b.dispatch(5, 5);
    const seen = { awareness: 1, spotted: true, sees: true, tx: 4, tz: 5, noise: null } as never;
    b.update({ dt: 0.1, arrived: false, p: seen });
    expect(b.drain()).toContain('spotted');
    for (let i = 0; i < 30; i++) b.update({ dt: 0.1, arrived: false, p: seen });
    expect([b.pace, b.goal, b.drain()]).toEqual(['stop', null, []]); // one shout per sighting, no steps towards Santa
    for (let i = 0; i < 25; i++) b.update({ dt: 0.1, arrived: false, p: { awareness: 0, spotted: false, sees: false, tx: 0, tz: 0, noise: null } as never });
    expect([b.state, b.searchPoint]).toEqual(['search', { x: 4, z: 5 }]);
  });
});

describe('reinforcements', () => {
  it('appear 12 m+ away and outside the view, wherever Santa stands', () => {
    expect(ENEMIES.wanted.spawnMinDistance).toBeGreaterThanOrEqual(12);
    const rig = new CameraRig(settings.camera, false);
    rig.resize(1920, 1080);
    const v = new THREE.Vector3(), m = playerJson.camera.boundsMargin, lines: string[] = [];
    for (const l of LEVELS.filter((x) => x.wanted.table.length > 0)) {
      let n = 0, none = 0, away = 0;
      for (let z = 0; z < l.grid.h; z += 2) for (let x = 0; x < l.grid.w; x += 2) {
        if (l.grid.isSolid(x, z)) continue;
        n++;
        const px = x + 0.5, pz = z + 0.5;
        rig.snap(Math.min(l.grid.w - m, Math.max(m, px)), Math.min(l.grid.h - m, Math.max(m, pz)));
        rig.camera.updateMatrixWorld();
        const inView = (a: number, b: number, k = 1 + EXTERIOR.reinforce.viewMargin) => { v.set(a, 0, b).project(rig.camera); return Math.abs(v.x) < k && Math.abs(v.y) < k; };
        const s = reinforcementSpot({ grid: l.grid, points: l.wanted.points, px, pz, minDist: 12, inView });
        if (!s) { none++; continue; }
        const [sx, sz] = [s.tile[0] + 0.5, s.tile[1] + 0.5];
        expect(Math.hypot(sx - px, sz - pz)).toBeGreaterThanOrEqual(12);
        expect(inView(sx, sz, 1)).toBe(false);
        if (!reachFrom(l.grid, [x, z] as Tile)(s.tile[0], s.tile[1])) away++;
      }
      lines.push(`${l.id}: ${n} places, ${none} must wait, ${away} on another roof`);
      expect(none / n, l.id).toBeLessThan(0.1);
    }
    console.log(lines.join('\n'));
  });
});

describe('spawns', () => {
  it.each(LEVELS.map((l) => [l.id, l] as const))('%s: nothing tall between Santa and the camera', (_id, l) => {
    const [px, pz] = l.spawns.player;
    // The camera looks from +x +z: walk that diagonal. Houses block for ~7 m, props for ~3 m.
    for (let d = 0.5; d <= 5; d += 0.25) for (const side of [-0.4, 0, 0.4]) {
      const x = px + 0.5 + d + side, z = pz + 0.5 + d - side;
      const inside = (o: { tile: [number, number]; size: [number, number] }) => x >= o.tile[0] && x < o.tile[0] + o.size[0] && z >= o.tile[1] && z < o.tile[1] + o.size[1];
      expect(l.houses.filter(inside).map((h) => h.id)).toEqual([]);
      if (d <= 1.5) expect(l.props.filter((p) => inside(p) && p.solid).map((p) => p.model)).toEqual([]);
    }
  });
});

describe('off-screen threats and silhouettes', () => {
  it('only chasing / searching enemies count, nearest first; the pulse speeds up when close', () => {
    const e = (state: string, x: number, active = true) => ({ x, z: 0, state, active });
    expect(huntersOf([e('chase', 9), e('patrol', 1), e('search', 4), e('chase', 2, false)], 0, 0).map((h) => h.d)).toEqual([4, 9]);
    const c = EXTERIOR.threats;
    expect(pulseHz(2, c)).toBeCloseTo(c.nearHz);
    expect(pulseHz(99, c)).toBeCloseTo(c.farHz);
    expect(pulseHz(10, c)).toBeGreaterThan(pulseHz(18, c));
  });

  it('draws scenery, then silhouettes, then the character; the outline hull gets none', () => {
    const root = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry()), hull = new THREE.Mesh(new THREE.BoxGeometry());
    hull.userData.outline = true;
    root.add(body, hull);
    const s = addSilhouette(root, '#ffffff');
    expect([s.length, s[0]!.renderOrder, body.renderOrder, hull.renderOrder]).toEqual([1, 1, 2, 2]);
    expect((s[0]!.material as THREE.Material).depthFunc).toBe(THREE.GreaterDepth);
  });
});
