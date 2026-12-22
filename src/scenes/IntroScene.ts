import { CinematicScene, type BeatSet } from './cinematic/CinematicScene';
import { INTRO } from '../systems/frontEnd';
import { buildNewsSet } from '../render/cinematic/newsSet';
import { buildPosterSet } from '../render/cinematic/posterSet';
import { buildCabinSets } from '../render/cinematic/cabinSet';
import { mountIntroOverlay, type IntroOverlay } from '../ui/introOverlay';

/** Intro models (preloaded before the first frame). */
const MODELS = ['santa', 'tax_agent', 'wanted_poster', 'nat_tree_pine_tall_a', 'hol_tree_snow_a', 'hol_tree_snow_b', 'hol_tree_snow_c', 'fireplace', 'fur_rug_round', 'easy_chair', 'fur_side_table', 'milk_cookies', 'acc_santa_hat', 'gift_classic', 'gift_star'];

/**
 * "Breaking news" intro, ~20 s: G.A.S.T. press conference → the WANTED poster slams onto a tree → Santa reads it in his cabin → "Not this year."
 * Plays on a new game (the flow routes there) and from Settings → Replay intro. Skippable (Skip button, tap, Esc, Enter).
 */
export class IntroScene extends CinematicScene {
  readonly id = 'intro' as const;
  protected readonly cfg = INTRO;
  private overlay: IntroOverlay | null = null;

  protected async buildSets(): Promise<BeatSet[]> {
    const { ctx } = this;
    await ctx.assets.preload(MODELS);
    const hooks = { kick: (a: number) => this.kick(a) };
    const snow = ctx.mobile ? ctx.config.render.snowCountMobile : ctx.config.render.snowCount;
    const [reading, leaving] = buildCabinSets(ctx.assets, this.cfg, hooks);
    return [buildNewsSet(ctx.assets, this.cfg), buildPosterSet(ctx.assets, this.cfg, hooks, Math.min(snow, 250)), reading, leaving];
  }

  protected override onMounted(): void {
    this.overlay = mountIntroOverlay(this.layer, this.cfg.text, this.cfg.params.tickerSpeed ?? 150);
    this.cleanups.push(() => this.overlay?.dispose());
  }

  protected override frame(index: number, local: number, dt: number): void {
    this.overlay?.news(index === 0);
    this.overlay?.stamp(index === 1 && local >= (this.cfg.params.stampAt ?? 1.5));
    this.overlay?.update(dt);
  }

  protected complete(): void {
    // The flow knows where this intro leads: Region 1 on a new game, the home screen when replayed.
    this.ctx.bus.emit('flow:event', { type: 'introDone' });
  }
}
