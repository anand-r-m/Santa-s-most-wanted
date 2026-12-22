import type { InteriorConfig } from '../../systems/interiorConfig';
import type { InteriorFlow } from '../../systems/interiorFlow';
import type { mountObjectives } from '../../ui/objectives';
import type { mountHintToast, WorldPops } from '../../ui/worldTags';
import type { InteriorStealth } from './interiorStealth';
import type { InteriorProps } from './interiorProps';

/** Objective chain, the "Hidden" pop, and the nudge when Santa reaches the tree without the letter. */
export class InteriorGuidance {
  private objective = '';
  private nag = 0;
  private hiddenIn: string | null = null;

  constructor(
    private cfg: InteriorConfig, private flow: InteriorFlow, private stealth: InteriorStealth, private props: InteriorProps,
    private pops: WorldPops, private hint: ReturnType<typeof mountHintToast>, private objectives: ReturnType<typeof mountObjectives>,
    private drop: { x: number; z: number },
  ) {}

  update(dt: number, x: number, z: number): void {
    const f = this.flow, st = this.stealth, T = this.cfg.text;
    if (f.objective !== this.objective) {
      this.objective = f.objective;
      this.objectives.set(f.objective);
    }
    if (st.hiddenIn !== this.hiddenIn) {
      this.hiddenIn = st.hiddenIn;
      this.props.setHidden(st.hiddenIn);
      if (st.hiddenIn) this.pops.show(T.hidden, x, 1.7, z);
    }
    this.nag = Math.max(0, this.nag - dt);
    if (f.phase === 'sneak' && !f.letterRead && this.nag <= 0 && Math.hypot(this.drop.x - x, this.drop.z - z) <= this.cfg.interact.range) {
      this.nag = 6;
      this.hint.show(T.letterFirst, 3);
    }
  }
}
