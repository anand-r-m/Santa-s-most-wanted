/** ?debug=1 inside a house: noise rings, the kid's hearing circle, wake/parent/flow readouts, teleport to the tree. */
import type * as THREE from 'three';
import type { DebugOverlay } from '../../debug/overlay';
import type { EventBus } from '../../core/events';
import type { Player } from '../../entities/player';
import type { InteriorFlow } from '../../systems/interiorFlow';
import type { InteriorStealth } from './interiorStealth';
import { NoiseRings, ringMesh } from '../../render/rings';
import { DIALOGUES } from '../../systems/dialogue';
import { answerHints, setAnswerHints } from '../../ui/modalKeys';
import type { InteriorModals } from './interiorModals';

export function mountInteriorDebug(
  d: DebugOverlay, bus: EventBus, scene: THREE.Scene, st: InteriorStealth, flow: InteriorFlow, player: Player,
  info: { template: string; seed: string; drop: { x: number; z: number } },
  modals: InteriorModals,
): { update(dt: number): void; dispose(): void } {
  const rings = new NoiseRings();
  scene.add(rings.root);
  const hearing = ringMesh(st.wake.cfg.hearing, '#9FF3FF', 0.35, 0.05, 24);
  hearing.position.set(st.wake.x, 0.05, st.wake.z);
  scene.add(hearing);
  let last = '';
  let dlg = 0;
  const offs = [
    bus.on('noise:emitted', (n) => {
      rings.add(n.x, n.z, n.radius);
      last = `${n.source} r${n.radius.toFixed(1)}`;
    }),
    d.info('room', () => `${info.template} · seed ${info.seed} · flow ${flow.phase}`),
    d.info('wake', () => `${(st.wake.value * 100).toFixed(0)}% ${st.wake.state} · gait ${st.steps.gait} · last noise ${last || '-'}`),
    d.info('parent', () => {
      const p = st.parent, w = p.watcher.perception;
      return `${p.state} · aware ${w.awareness.toFixed(2)}${w.spotted ? ' SPOTTED' : ''}${w.sees ? ' sees' : ''} · ${p.x.toFixed(1)},${p.z.toFixed(1)}`;
    }),
    d.button('→ tree', () => {
      player.motion.x = info.drop.x;
      player.motion.z = info.drop.z;
    }),
    d.button('wake +25%', () => {
      st.wake.value = Math.min(1, st.wake.value + 0.25);
      if (st.wake.value >= 1) st.wake.woke = true;
    }),
    d.button('kid awake', () => {
      st.wake.value = 1;
      st.wake.woke = true;
    }),
    d.button('dialogue ▸', () => {
      const def = DIALOGUES[dlg++ % DIALOGUES.length]!;
      modals.openDialogue(def.id);
    }),
    d.button('answers on/off', () => setAnswerHints(!answerHints.on)),
    d.info('talk', () => `shown: ${modals.shown.join(', ') || '-'} · wants ${modals.wantedGift?.id ?? '?'}`),
    d.button('undetectable', () => (st.undetectable = !st.undetectable)),
  ];
  return {
    update: (dt) => rings.update(dt),
    dispose() {
      for (const o of offs) o();
      rings.dispose();
      hearing.removeFromParent();
      hearing.geometry.dispose();
      (hearing.material as THREE.Material).dispose();
    },
  };
}
