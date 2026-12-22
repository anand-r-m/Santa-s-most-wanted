import { DomScene } from './flow/DomScene';
import { h } from '../ui/root';
import { PROGRESSION } from '../systems/progressionConfig';
import { draftCards, UPGRADES, type Upgrade } from '../systems/upgrades';

/**
 * Upgrade draft (STYLE.md upgrade cards): 3 random unowned cards, weighted by rarity. Tap (or press 1/2/3) to inspect,
 * tap again (or Enter) to take. Saves right after the pick.
 */
export class DraftScene extends DomScene {
  readonly id = 'draft' as const;
  protected readonly cls = 'screen-draft';
  private cards: { up: Upgrade; el: HTMLElement }[] = [];
  private selected = -1;
  private done = false;
  private hint!: HTMLElement;

  protected build(): void {
    const T = PROGRESSION.text.draft;
    const picks = draftCards(this.ctx.progress.upgrades, Math.random);
    const row = h('div', { class: 'draft-row' });
    picks.forEach((up, i) => {
      const R = UPGRADES.rarities[up.rarity];
      const el = h('button', { class: 'up-card', type: 'button', 'data-rarity': up.rarity },
        h('span', { class: 'up-strip' }, R.label),
        h('span', { class: 'up-well' }, up.icon),
        h('span', { class: 'up-name' }, up.name),
        h('span', { class: 'up-desc' }, up.desc),
        h('span', { class: 'up-key key' }, String(i + 1)));
      el.style.setProperty('--rar', R.color);
      el.style.animationDelay = `${0.15 + i * 0.18}s`;
      const flip = setTimeout(() => this.ctx.bus.emit('audio:play', { id: 'card_flip' }), (0.15 + i * 0.18) * 1000);
      this.cleanups.push(() => clearTimeout(flip));
      el.addEventListener('click', () => this.press(i));
      row.append(el);
      this.cards.push({ up, el });
    });
    this.hint = h('div', { class: 'draft-hint' }, picks.length ? T.hint : T.empty);
    const kids: HTMLElement[] = [h('div', { class: 'draft-kicker' }, T.kicker), h('div', { class: 'draft-title' }, T.title), row, this.hint];
    if (picks.length === 0) {
      const skip = h('button', { class: 'btn btn-primary', type: 'button' }, T.back);
      skip.addEventListener('click', () => this.flow({ type: 'draftDone' }));
      kids.push(skip);
    }
    this.root.append(h('div', { class: 'draft-box' }, ...kids));
    this.keys({
      Digit1: () => this.press(0), Digit2: () => this.press(1), Digit3: () => this.press(2),
      Numpad1: () => this.press(0), Numpad2: () => this.press(1), Numpad3: () => this.press(2),
      Enter: () => this.selected >= 0 && this.press(this.selected), Space: () => this.selected >= 0 && this.press(this.selected),
    });
  }

  /** First press inspects, pressing the same card again takes it. */
  private press(i: number): void {
    if (this.done || !this.cards[i]) return;
    if (this.selected === i) return this.take(i);
    this.selected = i;
    this.ctx.bus.emit('audio:play', { id: 'card_flip' });
    this.cards.forEach((c, k) => c.el.classList.toggle('sel', k === i));
    this.hint.textContent = PROGRESSION.text.draft.confirm;
  }

  private take(i: number): void {
    this.done = true;
    this.ctx.bus.emit('audio:play', { id: 'stinger.draft' });
    const c = this.cards[i]!;
    c.el.classList.add('taken');
    this.root.classList.add('picked');
    this.ctx.progress.addUpgrade(c.up.id);
    this.ctx.progress.persist();
    const t = setTimeout(() => this.flow({ type: 'draftDone' }), 800);
    this.cleanups.push(() => clearTimeout(t));
  }
}
