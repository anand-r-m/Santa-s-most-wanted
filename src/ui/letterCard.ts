/**
 * The kid's letter as a ruled paper card in the handwriting font (board 11 / STYLE: Gochi Hand on #F7F3EA with
 * 28 px rules): "Dear Santa,", the wish (the main one in CAPS), a short joke list, the signature.
 * A modal: it stays until tapped or closed with E / Enter. The scene holds the world still meanwhile.
 */
import type { Input } from '../core/input/input';
import type { Letter, LetterText } from '../systems/letters';
import type { UIRoot } from './root';
import { h } from './root';
import { bindModalKeys } from './modalKeys';

export class LetterCard {
  private layer: HTMLDivElement;
  private card: HTMLElement;
  private body = h('p', { class: 'letter-body' });
  private list = h('ul', { class: 'letter-list' });
  private listTitle = h('p', { class: 'letter-ps' });
  private from = h('p', { class: 'letter-from' });
  private offKeys: (() => void) | null = null;
  private onClose: (() => void) | null = null;

  constructor(ui: UIRoot, private input: Input, private text: LetterText) {
    this.layer = ui.layer('letter-layer');
    this.card = h('div', { class: 'letter-card', role: 'dialog' }, h('p', { class: 'letter-dear' }, text.dear), this.body, this.listTitle, this.list, this.from, h('span', { class: 'letter-close' }, text.close));
    this.layer.append(h('div', { class: 'letter-scrim' }), this.card);
    this.layer.addEventListener('pointerdown', () => this.hide());
  }

  get open(): boolean {
    return this.layer.classList.contains('on');
  }

  show(letter: Letter, onClose?: () => void): void {
    this.body.textContent = letter.text;
    this.listTitle.textContent = letter.list.length ? this.text.listTitle : '';
    this.list.replaceChildren(...letter.list.map((x) => h('li', {}, x)));
    this.from.textContent = `${this.text.signature} ${letter.from}`;
    this.onClose = onClose ?? null;
    this.layer.classList.add('on');
    this.offKeys?.();
    this.offKeys = bindModalKeys(this.input, { KeyE: () => this.hide(), Enter: () => this.hide(), Space: () => this.hide() });
  }

  hide(): void {
    if (!this.open) return;
    this.offKeys?.();
    this.offKeys = null;
    this.layer.classList.remove('on');
    const cb = this.onClose;
    this.onClose = null;
    cb?.();
  }

  dispose(): void {
    this.offKeys?.();
    this.layer.remove();
  }
}
