import * as THREE from 'three';
import type { DebugOverlay } from '../../debug/overlay';
import type { StealthLoop } from './stealthLoop';

const MAX_PTS = 64;

/** ?debug=1: per-enemy state/awareness/path lines, path drawing, undetectable toggle, Wanted buttons. */
export function mountStealthDebug(d: DebugOverlay, scene: THREE.Scene, s: StealthLoop): { update(): void; dispose(): void } {
  const group = new THREE.Group();
  group.name = 'debug-paths';
  group.visible = false;
  scene.add(group);
  const mat = new THREE.LineBasicMaterial({ color: '#F5D90A', depthTest: false });
  const lines = new Map<string, THREE.Line>();

  const drawPaths = () => {
    if (!group.visible) return;
    for (const e of s.enemies) {
      let line = lines.get(e.id);
      if (!line) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PTS * 3), 3));
        line = new THREE.Line(g, mat);
        line.frustumCulled = false;
        line.renderOrder = 10;
        lines.set(e.id, line);
        group.add(line);
      }
      const pts: [number, number][] = e.active && e.mover.path.length > 0 ? [[e.x, e.z], ...e.mover.path] : [];
      const attr = line.geometry.attributes.position as THREE.BufferAttribute;
      const n = Math.min(MAX_PTS, pts.length);
      for (let i = 0; i < n; i++) attr.setXYZ(i, pts[i]![0], 0.25, pts[i]![1]);
      attr.needsUpdate = true;
      line.geometry.setDrawRange(0, n);
    }
  };

  const offs = [
    d.info('wanted', () => {
      const m = s.wanted.meter;
      return `lv ${m.level} · heat ${m.heat.toFixed(2)} · unseen ${m.unseen.toFixed(0)} s · ticks ${s.detection.ticks}${s.undetectable ? ' · UNDETECTABLE' : ''}`;
    }),
    d.info('enemies', () =>
      s.enemies
        .map((e) => {
          const p = e.watcher.perception;
          const path = e.mover.path.length;
          return `\n  ${e.id.padEnd(15)} ${e.state.padEnd(10)} a=${p.awareness.toFixed(2)}${p.sees ? ' SEES' : '     '} path ${path} · A* ${e.mover.repaths}`;
        })
        .join(''),
    ),
    d.button('undetectable', () => (s.undetectable = !s.undetectable)),
    d.button('paths', () => (group.visible = !group.visible)),
    d.button('wanted +1', () => s.wanted.add(1)),
    d.button('wanted 0', () => s.wanted.set(0)),
  ];
  return {
    update: drawPaths,
    dispose() {
      for (const o of offs) o();
      for (const l of lines.values()) l.geometry.dispose();
      mat.dispose();
      group.removeFromParent();
    },
  };
}
