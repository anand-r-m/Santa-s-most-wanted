/** The one-time "Christmas Spirit is full" note, shown in whichever duel first fills the meter. */
import type { GameContext } from '../Scene';
import type { DuelHud } from '../../ui/duelHud';
import type { SpiritConfig } from '../../systems/duel/spirit';

const ID = 'spirit';

export class SpiritHint {
  private until = 0;

  constructor(private ctx: GameContext, private hud: DuelHud, private cfg: SpiritConfig) {}

  /** `ready` = the super can be pressed right now. The note goes when it is used or after `hintSeconds`. */
  update(ready: boolean): void {
    const now = performance.now();
    if (this.until) {
      if (!ready || now >= this.until) {
        this.until = 0;
        this.hud.setHint(null);
      }
      return;
    }
    const seen = this.ctx.progress.data.tutorial.seen;
    if (!ready || seen.includes(ID) || !this.ctx.settings().showHints) return;
    seen.push(ID);
    this.ctx.progress.persist();
    this.until = now + this.cfg.hintSeconds * 1000;
    this.hud.setHint(this.ctx.inputMode.kind === 'touch' ? this.cfg.text.hintTouch : this.cfg.text.hintDesktop);
  }
}
