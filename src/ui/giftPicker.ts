/**
 * The gift picker at the tree: the sack as a grid of ~6 gifts (icon + name), keys 1–6, a "📜 Letter" button to
 * re-read the letter, "Place it" / "Not yet". Picking only selects; "Place it" (or E) confirms.
 */
import type { Input } from '../core/input/input';
import type { Gift, GiftText } from '../systems/gifts';
import type { UIRoot } from './root';
import { h } from './root';
import { answerHints, bindModalKeys, numberKeys } from './modalKeys';

export interface GiftPickerHandlers { onPlace(g: Gift): void; onLetter(): void; onClose(): void; /** Debug: the gift the kid wants (shown with "answers on"). */ wantedId?: string }

export class GiftPicker {
  private layer: HTMLDivElement;
  private grid = h('div', { class: 'gp-grid' });
  private place: HTMLButtonElement;
  private pick: Gift | null = null;
  private gifts: Gift[] = [];
  private cells: HTMLButtonElement[] = [];
  private offKeys: (() => void) | null = null;
  private h: GiftPickerHandlers | null = null;

  constructor(ui: UIRoot, private input: Input, text: GiftText) {
    this.layer = ui.layer('gift-layer');
    const letter = h('button', { class: 'gp-letter', type: 'button' }, text.letterButton);
    letter.addEventListener('click', () => this.h?.onLetter());
    const later = h('button', { class: 'gp-later', type: 'button' }, text.later);
    later.addEventListener('click', () => this.close(true));
    this.place = h('button', { class: 'gp-place', type: 'button', disabled: '' }, text.place);
    this.place.addEventListener('click', () => this.confirm());
    const panel = h(
      'div', { class: 'gp-panel', role: 'dialog' },
      h('div', { class: 'gp-ribbon' }, text.title),
      h('div', { class: 'gp-inner' }, h('div', { class: 'gp-top' }, h('span', { class: 'gp-hint' }, text.hint), letter), this.grid, h('div', { class: 'gp-actions' }, later, h('span', { class: 'gp-keys' }, text.keysHint), this.place)),
    );
    this.layer.append(h('div', { class: 'gp-scrim' }), panel);
  }

  get open(): boolean {
    return this.layer.classList.contains('on');
  }

  show(gifts: Gift[], handlers: GiftPickerHandlers): void {
    this.gifts = gifts;
    this.h = handlers;
    this.pick = null;
    this.place.disabled = true;
    this.grid.replaceChildren();
    this.cells = gifts.map((g, i) => {
      const b = h('button', { class: 'gp-gift', type: 'button', 'data-gift': g.id, 'data-wanted': g.id === handlers.wantedId ? '1' : '0' }, h('span', { class: 'key gp-key' }, String(i + 1)), h('span', { class: 'gp-icon' }, g.icon), h('span', { class: 'gp-name' }, g.name));
      b.addEventListener('click', () => this.select(i));
      this.grid.append(b);
      return b;
    });
    this.layer.classList.add('on');
    this.layer.classList.toggle('show-answers', answerHints.on);
    this.input.releaseAll();
    this.offKeys?.();
    this.offKeys = bindModalKeys(this.input, { ...numberKeys(gifts.length, (i) => this.select(i)), KeyE: () => this.confirm(), Enter: () => this.confirm() });
  }

  /** Hide while the letter is open on top (the keys belong to the letter then). */
  suspend(): void {
    this.offKeys?.();
    this.offKeys = null;
    this.layer.classList.add('under');
  }

  resume(): void {
    this.layer.classList.remove('under');
    this.offKeys = bindModalKeys(this.input, { ...numberKeys(this.gifts.length, (i) => this.select(i)), KeyE: () => this.confirm(), Enter: () => this.confirm() });
  }

  private select(i: number): void {
    this.pick = this.gifts[i] ?? null;
    this.cells.forEach((c, j) => c.classList.toggle('sel', j === i));
    this.place.disabled = this.pick === null;
  }

  private confirm(): void {
    const g = this.pick;
    if (!g) return;
    const hd = this.h;
    this.close(false);
    hd?.onPlace(g);
  }

  close(notify: boolean): void {
    this.offKeys?.();
    this.offKeys = null;
    this.layer.classList.remove('on', 'under');
    const hd = this.h;
    this.h = null;
    if (notify) hd?.onClose();
  }

  dispose(): void {
    this.offKeys?.();
    this.layer.remove();
  }
}
