import type * as THREE from 'three';
import type { GameContext } from '../Scene';
import { createGrandpaWake, grandpaTalkWake } from '../../systems/grandpaWake';
import type { WakeMeter } from '../../systems/wakeMeter';
import type { Noise } from '../../world/detection';
import { WakeMeterUi, type WorldPops } from '../../ui/worldTags';
import type { InteriorModals } from './interiorModals';

/** The light-sleeping grandfather in the chair (rooms with a `grandpa` tile): his wake meter and his dialogue. */
export class GrandpaSleeper {
  private wake: WakeMeter;
  private ui: WakeMeterUi;
  private cooldown = 0;

  constructor(private ctx: GameContext, scene: THREE.Scene, text: ConstructorParameters<typeof WakeMeterUi>[1], private x: number, private z: number) {
    this.wake = createGrandpaWake(x, z);
    this.ui = new WakeMeterUi(ctx.ui, text);
    const gm = ctx.assets.create('grandpa');
    gm.root.position.set(x, 0.08, z);
    gm.root.rotation.y = Math.PI;
    scene.add(gm.root);
  }

  /** `active` = Santa is in the room (not in the flue). */
  update(dt: number, heard: readonly Noise[], active: boolean, modals: InteriorModals, pops: WorldPops): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!active) return;
    this.wake.update(dt);
    for (const n of heard) {
      if (this.wake.hear(n)) break;
    }
    if (!this.wake.woke || this.cooldown > 0 || modals.active) return;
    this.cooldown = 6;
    modals.openGrandpa((outcome) => {
      const fx = grandpaTalkWake(outcome);
      this.wake.sleep(fx.resetTo);
      pops.show(fx.pop, this.x, 1.8, this.z);
      if (fx.wanted > 0) this.ctx.bus.emit('wanted:add', { amount: fx.wanted, source: 'grandpa' });
    });
  }

  draw(camera: THREE.Camera): void {
    this.ui.update(this.wake.value, this.wake.state, this.x, 1.65, this.z, camera);
  }

  dispose(): void {
    this.ui.dispose();
  }
}
