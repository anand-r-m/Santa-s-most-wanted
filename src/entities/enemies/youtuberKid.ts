/**
 * Streamer brain (YouTuber kid): wanders, never chases or arrests. Spotting Santa → "film": he stops,
 * points the phone at Santa ("📱 LIVE") and the Wanted meter keeps building while Santa stays in view
 * (`filming`). Out of view for loseSightSeconds → back to wandering.
 */
import type { Perception } from '../../world/detection';
import { EnemyBrain, type BrainInput } from './brain';

export class StreamerBrain extends EnemyBrain {
  /** True while the camera is on Santa (the owner adds Wanted per second). */
  filming = false;

  override standDown(): void {
    this.filming = false;
    super.standDown();
  }

  protected onSpot(_p: Perception): void {
    this.enter('film');
    this.filming = true;
    this.emit('spotted');
  }

  protected updateEngaged(inp: BrainInput): void {
    if (this.state !== 'film') return;
    this.track(inp);
    this.pace = 'stop';
    this.goal = null;
    this.look = this.lastKnown;
    this.filming = inp.p.sees;
    if (this.lost >= this.o.timing.loseSightSeconds) {
      this.filming = false;
      this.emit('lost');
      this.enter('return');
    }
  }
}
