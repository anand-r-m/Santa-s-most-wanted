/**
 * Dialogue box (board 21): portrait + name plate, typewriter text (tap / E to skip), up to 3 choices
 * (keys 1/2/3, big touch buttons). Drive it from the owning scene: open(), update(dt) every frame (even while the
 * world is frozen), dispose(). The scene also freezes everything but the dawn clock while `active`.
 */
import type { Input } from '../core/input/input';
import type { InputMode } from '../core/input/mode';
import type { UIRoot } from './root';
import { h } from './root';
import { bindModalKeys, numberKeys, answerHints } from './modalKeys';
import { uiDuck, uiSfx } from './audioHooks';
import { DialogueRunner, type Dialogue, type DialogueUi } from '../systems/dialogue';

export interface DialogueOpen {
  def: Dialogue;
  vars?: Record<string, string>;
  portrait?: HTMLCanvasElement | null;
  onDone: (outcome: string, choice: number) => void;
}

export class DialogueBox {
  private layer: HTMLDivElement;
  private box: HTMLElement;
  private label = h('span', { class: 'dlg-label' });
  private line = h('p', { class: 'dlg-line' });
  private name = h('span', { class: 'dlg-name' });
  private well = h('div', { class: 'dlg-portrait' });
  private choicesEl = h('div', { class: 'dlg-choices' });
  private hint = h('span', { class: 'dlg-hint' });
  private next = h('span', { class: 'dlg-next' });
  private runner: DialogueRunner | null = null;
  private current: DialogueOpen | null = null;
  private shownState = '';
  private ticked = 0;
  private offKeys: (() => void) | null = null;
  private offHints: () => void;

  constructor(ui: UIRoot, private input: Input, private mode: InputMode, private cfg: DialogueUi) {
    this.layer = ui.layer('dialogue-layer');
    const card = h('div', { class: 'dlg-card' }, h('div', { class: 'dlg-top' }, this.label), this.line);
    const right = h('div', { class: 'dlg-main' }, card, this.choicesEl, h('div', { class: 'dlg-foot' }, this.hint, this.next));
    this.box = h('div', { class: 'dlg-box', role: 'dialog' }, h('div', { class: 'dlg-side' }, this.well, this.name), right);
    this.layer.append(h('div', { class: 'dlg-scrim' }), this.box);
    this.box.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('.dlg-choice')) return;
      this.advance();
    });
    this.offHints = () => answerHints.listeners.delete(this.refresh);
    answerHints.listeners.add(this.refresh);
  }

  get active(): boolean {
    return this.current !== null;
  }

  get id(): string | null {
    return this.current?.def.id ?? null;
  }

  open(o: DialogueOpen): void {
    this.close();
    this.current = o;
    this.runner = new DialogueRunner(o.def, this.cfg.charsPerSecond, o.vars ?? {});
    this.well.replaceChildren();
    if (o.portrait) this.well.append(o.portrait);
    this.well.dataset.mood = o.def.speaker.mood;
    this.name.textContent = this.runner.speakerName;
    this.label.textContent = o.def.label;
    this.hint.textContent = this.mode.kind === 'touch' ? this.cfg.hintTouch : this.cfg.hintKeys;
    this.shownState = '';
    this.ticked = 0;
    this.layer.classList.add('on');
    uiSfx('ui_open');
    uiDuck('dialogue', true);
    this.input.releaseAll();
    this.offKeys = bindModalKeys(this.input, {
      ...numberKeys(3, (i) => this.pick(i)),
      KeyE: () => this.advance(),
    });
    this.refresh();
  }

  /** Close without reporting an outcome (the scene is leaving). */
  close(): void {
    this.offKeys?.();
    this.offKeys = null;
    this.current = null;
    this.runner = null;
    this.layer.classList.remove('on');
    uiDuck('dialogue', false);
  }

  private advance(): void {
    const r = this.runner;
    if (!r) return;
    r.advance();
    this.finishIfDone();
  }

  private pick(i: number): void {
    const r = this.runner;
    if (!r) return;
    if (r.state === 'line') return this.advance(); // 1/2/3 during the typewriter = skip it
    if (r.choose(i)) this.refresh();
  }

  private finishIfDone(): void {
    const r = this.runner, cur = this.current;
    if (!r || !cur) return;
    if (r.done) {
      const outcome = r.outcome ?? 'done', choice = r.picked;
      this.close();
      cur.onDone(outcome, choice);
    }
  }

  update(dt: number): void {
    const r = this.runner;
    if (!r) return;
    r.update(dt);
    const shown = r.visibleText;
    if (shown.length < this.ticked) this.ticked = shown.length; // next line
    if (shown.length - this.ticked >= 2 && /\S$/.test(shown)) { this.ticked = shown.length; uiSfx('type_tick'); }
    this.line.textContent = shown;
    this.next.classList.toggle('on', r.revealed && r.state !== 'choices');
    this.next.textContent = this.cfg.next;
    if (r.state !== this.shownState) this.refresh();
  }

  private refresh = (): void => {
    const r = this.runner;
    if (!r) return;
    this.shownState = r.state;
    this.box.dataset.state = r.state;
    this.choicesEl.replaceChildren();
    r.choices.forEach((c, i) => {
      const b = h('button', { class: 'dlg-choice', type: 'button', 'data-outcome': c.outcome }, h('span', { class: 'key' }, String(i + 1)), h('span', { class: 'dlg-choice-text' }, `“${c.text}”`));
      if (answerHints.on) b.append(h('span', { class: 'dlg-debug' }, `→ ${c.outcome}`));
      b.addEventListener('click', () => {
        b.blur();
        this.pick(i);
      });
      this.choicesEl.append(b);
    });
    this.choicesEl.style.visibility = r.state === 'choices' ? 'visible' : 'hidden';
    if (r.state === 'response') this.choicesEl.replaceChildren();
  };

  dispose(): void {
    this.close();
    this.offHints();
    this.layer.remove();
  }
}
