/**
 * Chimney riddle panel (board 9): kraft panel with a green ribbon, header "CHIMNEY LOCK · 1 OF 3", the
 * answer timer, the riddle, 4 answers (A–D / 1–4 keys; the absurd one in G.A.S.T. yellow), "Back off".
 * Reads the RiddleLock; the owning scene calls update(dt).
 */
import type { EventBus } from '../core/events';
import type { Input } from '../core/input/input';
import type { RiddleLock } from '../systems/riddleLock';
import type { RiddleConfig, RiddleText } from '../systems/riddles';
import type { UIRoot } from './root';
import { h } from './root';
import { answerHints, bindModalKeys } from './modalKeys';

const LETTERS = ['A', 'B', 'C', 'D'];
const CODES = ['KeyA', 'KeyB', 'KeyC', 'KeyD'];

export function formatSeconds(s: number): string {
  const t = Math.max(0, Math.ceil(s));
  return `0:${String(t).padStart(2, '0')}`;
}

export class RiddlePanel {
  private layer: HTMLDivElement;
  private panel: HTMLElement;
  private head = h('span', { class: 'rid-head' });
  private clock = h('span', { class: 'rid-clock' });
  private bar = h('span', { class: 'rid-bar-fill' });
  private question = h('div', { class: 'rid-q' });
  private answers = h('div', { class: 'rid-answers' });
  private flashLabel = h('div', { class: 'rid-flash' });
  private offKeys: (() => void) | null = null;
  private offs: (() => void)[] = [];

  constructor(ui: UIRoot, bus: EventBus, private input: Input, private lock: RiddleLock, private cfg: RiddleConfig, private text: RiddleText) {
    this.layer = ui.layer('riddle-layer');
    const back = h('button', { class: 'rid-back', type: 'button', 'aria-label': text.back }, text.back);
    back.addEventListener('click', () => lock.cancel());
    this.panel = h(
      'div', { class: 'rid-panel', role: 'dialog' },
      h('div', { class: 'rid-ribbon' }),
      h('div', { class: 'rid-inner' }, h('div', { class: 'rid-top' }, this.head, this.clock), h('div', { class: 'rid-bar' }, this.bar), this.question, this.answers, h('div', { class: 'rid-foot' }, text.footer), this.flashLabel),
    );
    this.layer.append(back, this.panel);
    const refresh = () => this.refresh();
    answerHints.listeners.add(refresh);
    this.offs.push(
      () => answerHints.listeners.delete(refresh),
      bus.on('lock:riddle', () => this.show()),
      bus.on('lock:wrong', ({ reason }) => this.wrong(reason)),
      bus.on('lock:solved', () => this.hide(this.text.right)),
      bus.on('lock:cancel', () => this.hide()),
    );
  }

  private show(): void {
    const v = this.lock.view;
    if (!v) return;
    this.layer.classList.add('on');
    this.layer.classList.remove('jam');
    this.flashLabel.textContent = '';
    this.head.textContent = this.text.header.replace('{n}', String(v.n)).replace('{total}', String(v.total));
    this.question.textContent = v.riddle.q;
    this.answers.replaceChildren();
    v.answers.forEach((a, i) => {
      const b = h('button', { class: `rid-answer${a.absurd ? ' absurd' : ''}`, type: 'button' }, h('span', { class: 'key' }, LETTERS[i]!), h('span', { class: 'rid-answer-text' }, a.text));
      b.dataset.correct = a.correct ? '1' : '0';
      b.addEventListener('click', () => this.pick(i));
      this.answers.append(b);
    });
    this.offKeys?.();
    const keys: Record<string, () => void> = { Backspace: () => this.lock.cancel() };
    CODES.forEach((c, i) => {
      keys[c] = () => this.pick(i);
      keys[`Digit${i + 1}`] = () => this.pick(i);
      keys[`Numpad${i + 1}`] = () => this.pick(i);
    });
    this.offKeys = bindModalKeys(this.input, keys);
    this.input.releaseAll();
    this.refresh();
  }

  private refresh(): void {
    this.layer.classList.toggle('show-answers', answerHints.on);
  }

  private pick(i: number): void {
    this.lock.answer(i);
  }

  private wrong(reason: 'wrong' | 'timeout'): void {
    this.layer.classList.add('jam');
    this.flashLabel.textContent = reason === 'timeout' ? this.text.timeout : this.text.wrong;
    this.panel.classList.remove('shake');
    void this.panel.offsetWidth; // restart the CSS animation
    this.panel.classList.add('shake');
  }

  private hide(flash = ''): void {
    void flash;
    this.offKeys?.();
    this.offKeys = null;
    this.layer.classList.remove('on', 'jam');
  }

  update(): void {
    if (!this.lock.active) return;
    const left = Math.max(0, this.lock.timeLeft);
    this.clock.textContent = formatSeconds(left);
    this.bar.style.width = `${(left / this.cfg.seconds) * 100}%`;
    this.layer.classList.toggle('low', left <= 5);
  }

  dispose(): void {
    this.offKeys?.();
    for (const o of this.offs) o();
    this.layer.remove();
  }
}
