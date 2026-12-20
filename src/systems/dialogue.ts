/**
 * Reusable dialogue system (pure logic). data/dialogues.json: a speaker, lines, and up to 3 choices, each
 * with an `outcome` id and a `response` line. The runner is a small state machine driven by the UI
 * (ui/dialogue.ts): typewriter reveal, skip, choose, done. The caller decides what an outcome means
 * (M7: success / okay / fail for the kid; M11: the Aunty; M13: the intro, with no choices).
 */
import { V, type Json } from '../data/validate';
import { shuffled } from '../core/rng';
import dialoguesJson from '../data/dialogues.json';

export const MOODS = ['neutral', 'scared', 'sleepy', 'angry', 'happy', 'smug'] as const;
export type Mood = (typeof MOODS)[number];

export interface Speaker { name: string; portrait: string; mood: Mood }
export interface DialogueChoice { text: string; outcome: string; response: string }
export interface Dialogue { id: string; pool: string; label: string; speaker: Speaker; lines: string[]; choices: DialogueChoice[] }
export interface DialogueUi { charsPerSecond: number; hintKeys: string; hintTouch: string; next: string }
export interface DialogueFile { ui: DialogueUi; dialogues: Dialogue[] }

export const MAX_CHOICES = 3;

export function parseDialogues(raw: Json, file = 'dialogues.json'): DialogueFile {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const u = v.obj(o.ui, 'ui');
  const ui: DialogueUi = {
    charsPerSecond: v.num(u.charsPerSecond, 'ui.charsPerSecond', 1),
    hintKeys: v.str(u.hintKeys, 'ui.hintKeys'), hintTouch: v.str(u.hintTouch, 'ui.hintTouch'), next: v.str(u.next, 'ui.next'),
  };
  const dialogues = v.arr(o.dialogues, 'dialogues').map((r, i): Dialogue => {
    const p = `dialogues[${i}]`;
    const d = v.obj(r, p);
    const sp = v.obj(d.speaker, `${p}.speaker`);
    const mood = v.str(sp.mood, `${p}.speaker.mood`);
    if (!(MOODS as readonly string[]).includes(mood)) v.fail(`${p}.speaker.mood`, `must be one of ${MOODS.join(', ')}`);
    const lines = v.arr(d.lines, `${p}.lines`).map((l, j) => v.str(l, `${p}.lines[${j}]`));
    if (lines.length === 0) v.fail(`${p}.lines`, 'needs at least one line');
    const choices = v.arr(d.choices ?? [], `${p}.choices`).map((c, j): DialogueChoice => {
      const q = `${p}.choices[${j}]`;
      const co = v.obj(c, q);
      return { text: v.str(co.text, `${q}.text`), outcome: v.str(co.outcome, `${q}.outcome`), response: v.str(co.response, `${q}.response`) };
    });
    if (choices.length > MAX_CHOICES) v.fail(`${p}.choices`, `at most ${MAX_CHOICES} choices`);
    for (const c of choices) if (c.outcome === '') v.fail(`${p}.choices`, 'outcome must not be empty');
    return {
      id: v.str(d.id, `${p}.id`), pool: v.str(d.pool, `${p}.pool`), label: v.str(d.label, `${p}.label`),
      speaker: { name: v.str(sp.name, `${p}.speaker.name`), portrait: v.str(sp.portrait, `${p}.speaker.portrait`), mood: mood as Mood },
      lines, choices,
    };
  });
  if (new Set(dialogues.map((d) => d.id)).size !== dialogues.length) v.fail('dialogues', 'duplicate dialogue id');
  return { ui, dialogues };
}

export const DIALOGUE_FILE = parseDialogues(dialoguesJson);
export const DIALOGUES = DIALOGUE_FILE.dialogues;

export function dialoguesInPool(pool: string, list: Dialogue[] = DIALOGUES): Dialogue[] {
  return list.filter((d) => d.pool === pool);
}

export function dialogueById(id: string, list: Dialogue[] = DIALOGUES): Dialogue | undefined {
  return list.find((d) => d.id === id);
}

/** "{kid}" etc. in dialogue text. Unknown keys stay as written. */
export function fillVars(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

/**
 * Hands out a pool's dialogues without repeating one until all have been used (one deck per house, so the
 * same dialogue never comes twice in a house; with a pool smaller than the wake count it reshuffles, never
 * starting with the one just used).
 */
export class DialogueDeck {
  private left: Dialogue[] = [];
  readonly used: string[] = [];

  constructor(private pool: Dialogue[], private rng: () => number) {
    if (pool.length === 0) throw new Error('DialogueDeck needs at least one dialogue');
  }

  next(): Dialogue {
    if (this.left.length === 0) {
      const last = this.used[this.used.length - 1];
      this.left = shuffled(this.pool, this.rng);
      if (this.left.length > 1 && this.left[this.left.length - 1]!.id === last) this.left.unshift(this.left.pop()!);
    }
    const d = this.left.pop()!;
    this.used.push(d.id);
    return d;
  }
}

export type RunnerState = 'line' | 'choices' | 'response' | 'done';

/** One conversation. The UI calls update(dt) for the typewriter, advance() on tap / E, choose(i) on a choice. */
export class DialogueRunner {
  state: RunnerState = 'line';
  lineIndex = 0;
  /** Index of the choice taken, or -1. */
  picked = -1;
  outcome: string | null = null;
  private chars = 0;
  private text: string;

  constructor(readonly def: Dialogue, private charsPerSecond: number, private vars: Record<string, string> = {}) {
    this.text = fillVars(def.lines[0]!, vars);
  }

  get speakerName(): string {
    return fillVars(this.def.speaker.name, this.vars);
  }

  /** The line currently being shown (full text). */
  get fullText(): string {
    return this.text;
  }

  get visibleText(): string {
    return this.text.slice(0, Math.floor(this.chars));
  }

  get revealed(): boolean {
    return this.chars >= this.text.length;
  }

  get done(): boolean {
    return this.state === 'done';
  }

  get choices(): DialogueChoice[] {
    return this.def.choices;
  }

  update(dt: number): void {
    if (this.state === 'done' || this.revealed) return;
    this.chars = Math.min(this.text.length, this.chars + dt * this.charsPerSecond);
    this.settle();
  }

  /** Tap / E: finish the typewriter, or go to the next line / the choices / the end. */
  advance(): void {
    if (this.state === 'done' || this.state === 'choices') return;
    if (!this.revealed) {
      this.chars = this.text.length;
      this.settle();
      return;
    }
    if (this.state === 'response') return this.finish();
    if (this.lineIndex < this.def.lines.length - 1) {
      this.lineIndex++;
      this.setText(this.def.lines[this.lineIndex]!);
    } else if (this.def.choices.length === 0) this.finish();
  }

  /** Take choice `i` (only while the choices are showing). Returns false if it can't be taken now. */
  choose(i: number): boolean {
    if (this.state !== 'choices') return false;
    const c = this.def.choices[i];
    if (!c) return false;
    this.picked = i;
    this.outcome = c.outcome;
    this.state = 'response';
    this.setText(c.response);
    return true;
  }

  private setText(t: string): void {
    this.text = fillVars(t, this.vars);
    this.chars = 0;
  }

  /** After a line is fully shown: the last line with choices opens them; the last line without ends. */
  private settle(): void {
    if (this.state !== 'line' || !this.revealed) return;
    if (this.lineIndex < this.def.lines.length - 1) return;
    if (this.def.choices.length > 0) this.state = 'choices';
  }

  private finish(): void {
    this.state = 'done';
    this.outcome ??= 'done';
  }
}
