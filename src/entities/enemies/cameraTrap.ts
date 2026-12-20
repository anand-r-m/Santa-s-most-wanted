/**
 * Trap brain (camera-trap dad's tripod): a static camera with a fixed cone. Spotted → "trigger"
 * (the owner flashes, adds Wanted and sends the responder out of his house), then "cooldown" for
 * rearmSeconds with the cone off, then watching again.
 */
import type { Perception } from '../../world/detection';
import { EnemyBrain, type BrainInput, type BrainOptions } from './brain';

export class TrapBrain extends EnemyBrain {
  constructor(o: BrainOptions, private rearmSeconds: number) {
    super(o);
  }

  protected onSpot(_p: Perception): void {
    this.enter('cooldown');
    this.emit('trigger');
  }

  protected updateEngaged(inp: BrainInput): void {
    if (this.state !== 'cooldown') return;
    this.track(inp);
    this.pace = 'stop';
    if (this.timer >= this.rearmSeconds) {
      this.enter('patrol');
      this.emit('rearmed');
    }
  }
}
