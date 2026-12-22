import { DomScene } from './flow/DomScene';
import { h } from '../ui/root';
import { dawnSkySvg } from '../ui/dawnSky';
import { formatClock } from '../systems/dawnTimer';
import { fmt, PROGRESSION } from '../systems/progressionConfig';
import { RATING_ORDER } from '../systems/rating';
import { regionById } from '../systems/regions';
import { abilityInfo, isAbilityId } from '../systems/combat/combatConfig';
import { ABILITIES } from './DuelScene';
import type { SummaryInfo } from '../core/gameFlow';

interface Row { el: HTMLElement; val: HTMLElement; target: number; format: (n: number) => string; at: number }

/** Dawn summary (board 24): sunrise behind a gift-wrap card, rows count up one by one, the rating stamp thumps in. */
export class SummaryScene extends DomScene {
  readonly id = 'summary' as const;
  protected readonly cls = 'screen-summary';
  private rows: Row[] = [];
  private t = 0;
  private stamp!: HTMLElement;
  private stamped = false;
  private extras: HTMLElement[] = [];
  private stampAt = 0;

  protected build(params: Record<string, unknown>): void {
    const info = params as unknown as SummaryInfo;
    const T = PROGRESSION.text.summary, R = PROGRESSION.rating;
    const r = info.result;
    const sky = h('div', { class: 'dawn-sky' });
    sky.innerHTML = dawnSkySvg();

    const night = this.ctx.progress.completed.size;
    const defs: [string, number, (n: number) => string][] = [
      [T.gifts, r.delivered, (n) => `${n} / ${r.total}`],
      [T.right, r.right, (n) => `${n} / ${r.total}`],
      [T.spotted, r.spotted, String],
      [T.woken, r.woken, String],
      [T.duels, r.duelsWon, String],
      [T.time, Math.max(0, Math.round(r.secondsLeft)), formatClock],
    ];
    const card = h('div', { class: 'wrap-card' });
    const inner = h('div', { class: 'wrap-inner' });
    inner.append(h('span', { class: 'wrap-kicker' }, fmt(T.kicker, { n: night })), h('span', { class: 'wrap-title' }, regionName(r.regionId)));
    defs.forEach(([label, target, format], i) => {
      const val = h('span', { class: 'row-val' }, format(0));
      const el = h('div', { class: 'sum-row' }, h('span', { class: 'row-key' }, label), val);
      inner.append(el);
      this.rows.push({ el, val, target, format, at: 0.5 + i * 0.4 });
    });
    this.stampAt = 0.5 + defs.length * 0.4 + 0.3;

    const wrong = r.gifts.filter((g) => !g.correct);
    const kids = h('div', { class: 'sum-kids' }, h('span', { class: 'sum-sub' }, T.kidsTitle));
    if (wrong.length === 0) kids.append(h('div', { class: 'kid-line ok' }, T.allRight));
    for (const g of wrong) kids.append(h('div', { class: 'kid-line' }, g.line));
    inner.append(kids);

    const chips = h('div', { class: 'rating-chips' });
    for (const id of [...RATING_ORDER].reverse()) {
      const chip = h('span', { class: `rating-chip${id === info.rating ? ' on' : ''}` }, R.labels[id]);
      if (id === info.rating) chip.style.background = R.colors[id];
      chips.append(chip);
    }
    inner.append(h('div', { class: 'sum-rating' }, h('span', { class: 'sum-sub' }, T.ratingTitle), chips));
    if (info.newAbility) {
      const id = info.newAbility;
      const name = isAbilityId(id) ? `${abilityInfo(ABILITIES, id).icon} ${abilityInfo(ABILITIES, id).label}` : id;
      this.extras.push(h('div', { class: 'sum-unlock' }, fmt(T.newAbility, { ability: name })));
    }
    if (info.newBest) this.extras.push(h('div', { class: 'sum-best' }, T.best));
    for (const e of this.extras) inner.append(e);
    card.append(h('div', { class: 'wrap-ribbon' }), inner);

    this.stamp = h('div', { class: 'rating-stamp' }, ...R.stamp[info.rating].split('\n').flatMap((l, i) => (i ? [h('br'), l] : [l])));
    this.stamp.style.color = R.colors[info.rating];
    this.stamp.style.borderColor = R.colors[info.rating];
    const next = h('button', { class: 'btn btn-primary sum-next', type: 'button' }, T.continue);
    const go = () => this.flow({ type: 'summaryContinue' });
    next.addEventListener('click', go);
    this.root.append(sky, card, this.stamp, next);
    this.keys({ Enter: go, Space: go, KeyE: go });
  }

  protected override tick(dt: number): void {
    this.t += dt;
    for (const r of this.rows) {
      const k = Math.min(1, Math.max(0, (this.t - r.at) / 0.4));
      const on = this.t >= r.at;
      if (on && !r.el.classList.contains('on')) this.ctx.bus.emit('audio:play', { id: 'counter_pop' });
      r.el.classList.toggle('on', on);
      r.val.textContent = r.format(Math.round(r.target * k));
    }
    if (!this.stamped && this.t >= this.stampAt) {
      this.stamped = true;
      this.stamp.classList.add('on');
      this.ctx.bus.emit('audio:play', { id: 'stamp' });
      this.root.classList.add('stamped');
    }
  }
}

function regionName(id: string): string {
  return regionById(id)?.name ?? id;
}
