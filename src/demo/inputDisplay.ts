/** Shows what the scripted player presses: key caps / mouse on the left, the same action on a ghost phone on the right. */
import { h } from '../ui/root';
import type { Action } from '../core/input/input';

type Ctx = 'explore' | 'indoor' | 'duel' | 'none';
interface Cap { a: Action; key: string; label: string; ctx: Ctx[] }

const CAPS: Cap[] = [
  { a: 'dash', key: 'SHIFT', label: 'dash', ctx: ['explore', 'indoor', 'duel'] },
  { a: 'tiptoe', key: 'C', label: 'walk / tiptoe', ctx: ['indoor'] },
  { a: 'interact', key: 'E', label: 'use', ctx: ['explore', 'indoor'] },
  { a: 'ability1', key: '1', label: '', ctx: ['duel'] },
  { a: 'ability2', key: '2', label: '', ctx: ['duel'] },
  { a: 'ability3', key: '3', label: 'abilities', ctx: ['duel'] },
];
const TOUCH: { a: Action; icon: string; cls: string; ctx: Ctx[] }[] = [
  { a: 'attack', icon: '🍬', cls: 'big', ctx: ['duel'] },
  { a: 'interact', icon: 'USE', cls: 'big', ctx: ['explore', 'indoor'] },
  { a: 'dash', icon: '💨', cls: 'dash', ctx: ['explore', 'indoor', 'duel'] },
  { a: 'ability1', icon: '1', cls: 'a1', ctx: ['duel'] },
  { a: 'ability2', icon: '2', cls: 'a2', ctx: ['duel'] },
  { a: 'ability3', icon: '3', cls: 'a3', ctx: ['duel'] },
  { a: 'super', icon: '🦌', cls: 'sup', ctx: ['duel'] },
];

export class InputDisplay {
  readonly root = h('div', { class: 'demo-input' });
  private byAction = new Map<string, HTMLElement[]>();
  private knob = h('i', { class: 'di-knob' });
  private held = new Map<string, number>();
  private ctx: Ctx = 'none';

  constructor(parent: HTMLElement) {
    const reg = (a: string, el: HTMLElement) => {
      this.byAction.set(a, [...(this.byAction.get(a) ?? []), el]);
      return el;
    };
    const key = (a: string, text: string, cls = '') => reg(a, h('b', { class: `di-key ${cls}` }, text));
    const wasd = h('div', { class: 'di-wasd' }, key('up', 'W', 'w'), key('left', 'A'), key('down', 'S'), key('right', 'D'));
    const caps = CAPS.map((c) => h('div', { class: 'di-cap', 'data-ctx': c.ctx.join(' ') }, key(c.a, c.key), h('small', {}, c.label)));
    const mouse = h('div', { class: 'di-cap', 'data-ctx': 'duel' }, h('div', { class: 'di-mouse' }, reg('attack', h('b', { class: 'di-ml' })), reg('super', h('b', { class: 'di-mr' }))), h('small', {}, 'attack / super'));
    const keys = h('div', { class: 'di-keys' }, wasd, ...caps, mouse);
    const phone = h('div', { class: 'di-phone' }, h('div', { class: 'di-stick' }, this.knob),
      ...TOUCH.map((t) => { const b = reg(t.a, h('b', { class: `di-btn ${t.cls}` }, t.icon)); b.dataset.ctx = t.ctx.join(' '); return b; }));
    this.root.append(keys, phone);
    parent.append(this.root);
  }

  context(c: Ctx): void {
    if (c === this.ctx) return;
    this.ctx = c;
    this.root.classList.toggle('on', c !== 'none');
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-ctx]')) el.hidden = !el.dataset.ctx!.split(' ').includes(c);
  }

  /** Light an action up (stays lit a moment so a tap is readable). */
  flash(a: Action, ms = 260): void {
    this.held.set(a, performance.now() + ms);
  }

  /** The stick vector of this frame (x right, y up). */
  axis(x: number, y: number): void {
    const now = performance.now();
    if (x > 0.35) this.held.set('right', now + 90);
    if (x < -0.35) this.held.set('left', now + 90);
    if (y > 0.35) this.held.set('up', now + 90);
    if (y < -0.35) this.held.set('down', now + 90);
    this.knob.style.transform = `translate(${x * 22}px, ${-y * 22}px)`;
  }

  update(): void {
    const now = performance.now();
    for (const [a, els] of this.byAction) for (const el of els) el.classList.toggle('lit', (this.held.get(a) ?? 0) > now);
  }
}
