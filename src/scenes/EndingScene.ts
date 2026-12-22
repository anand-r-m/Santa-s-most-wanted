import { CinematicScene, type BeatSet } from './cinematic/CinematicScene';
import { ENDING } from '../systems/frontEnd';
import { PROGRESSION } from '../systems/progressionConfig';
import { buildWorkshopSet } from '../render/cinematic/workshopSet';
import { buildSleighSet } from '../render/cinematic/sleighSet';
import { buildDoorstepSet, DOORSTEP_MODELS } from '../render/cinematic/doorstepSet';
import { mountEndingResults, type ResultsText } from '../ui/endingResults';
import { h } from '../ui/root';

const MODELS = ['santa', 'elf', 'fireplace', 'hol_sled', 'hol_reindeer', 'candy_cane_tower', 'hol_tree_snow_c', ...DOORSTEP_MODELS];

/**
 * Victory ending (after Krampus): the paperwork burns in the workshop fireplace → the sleigh lifts off into the sunrise →
 * an audit notice lands on the doormat ("…Ho ho… no.") → the run's results → credits. Skip jumps straight to the results.
 */
export class EndingScene extends CinematicScene {
  readonly id = 'ending' as const;
  protected readonly cfg = ENDING;
  private notice: HTMLElement | null = null;

  protected async buildSets(): Promise<BeatSet[]> {
    const { ctx } = this;
    await ctx.assets.preload(MODELS);
    const hooks = { kick: (a: number) => this.kick(a) };
    const snow = ctx.mobile ? ctx.config.render.snowCountMobile : ctx.config.render.snowCount;
    return [buildWorkshopSet(ctx.assets, this.cfg), buildSleighSet(ctx.assets, this.cfg, this.cfg.beats[1]!.seconds), buildDoorstepSet(ctx.assets, this.cfg, hooks, snow)];
  }

  protected override onMounted(): void {
    const T = this.cfg.text;
    this.notice = h('div', { class: 'end-notice' },
      h('div', { class: 'en-seal' }, T.noticeSeal ?? ''), h('div', { class: 'en-title' }, T.noticeTitle ?? ''), h('div', { class: 'en-sub' }, T.noticeSub ?? ''), h('div', { class: 'en-tag' }, T.noticeTag ?? ''));
    this.layer.append(this.notice);
  }

  protected override frame(index: number, local: number): void {
    this.notice?.classList.toggle('on', index === 2 && local >= (this.cfg.params.bellAt ?? 3.3));
  }

  protected complete(): void {
    const T = this.cfg.text as unknown as ResultsText;
    this.cleanups.push(mountEndingResults(this.layer, T, this.ctx.progress.totals(), PROGRESSION.rating, () => this.ctx.bus.emit('flow:event', { type: 'endingDone' })));
  }
}
