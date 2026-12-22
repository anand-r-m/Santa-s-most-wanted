/**
 * The interior's modal screens: the kid's letter, the gift picker at the tree, and the talk-your-way-out
 * dialogue. While any is open (or the kid just sat up, before the dialogue) `active` is true and the scene
 * freezes everything but the dawn clock (which lives in the suspended exterior's background()).
 */
import type { GameContext } from '../Scene';
import type { Letter } from '../../systems/letters';
import { LETTER_FILE } from '../../systems/letters';
import { GIFT_FILE, giftById, recordGift, type Gift } from '../../systems/gifts';
import { DIALOGUE_FILE, DialogueDeck, dialogueById, dialoguesInPool, type Dialogue } from '../../systems/dialogue';
import { kidTalkEffect } from '../../systems/kidTalk';
import type { InteriorConfig } from '../../systems/interiorConfig';
import { seededRng } from '../../core/rng';
import { Portraits } from '../../render/portrait';
import { DialogueBox } from '../../ui/dialogue';
import { LetterCard } from '../../ui/letterCard';
import { GiftPicker } from '../../ui/giftPicker';
import type { WorldPops } from '../../ui/worldTags';
import type { InteriorStealth } from './interiorStealth';

export interface ModalSetup {
  houseId: string;
  letter: Letter;
  /** The gifts on offer (systems/gifts pickerGifts). */
  gifts: Gift[];
  seed: string;
  bed: { x: number; z: number };
  /** Santa chose a gift: start placing it. */
  onGift(g: Gift): void;
}

export class InteriorModals {
  readonly dialogue: DialogueBox;
  private letterCard: LetterCard;
  private picker: GiftPicker;
  private portraits: Portraits;
  private deck: DialogueDeck;
  /** Seconds until the kid's dialogue opens (the kid has just sat up). */
  private pending = 0;
  private pendingDef: Dialogue | null = null;
  /** The dialogue on screen came from the kid waking (its outcome changes the stealth state). */
  private isKidTalk = false;
  private vars: Record<string, string>;

  constructor(private ctx: GameContext, private cfg: InteriorConfig, private s: ModalSetup, private stealth: InteriorStealth, private pops: WorldPops) {
    this.dialogue = new DialogueBox(ctx.ui, ctx.input, ctx.inputMode, DIALOGUE_FILE.ui);
    this.letterCard = new LetterCard(ctx.ui, ctx.input, LETTER_FILE.text);
    this.picker = new GiftPicker(ctx.ui, ctx.input, GIFT_FILE.text);
    this.portraits = new Portraits(ctx.view.renderer, ctx.assets);
    this.deck = new DialogueDeck(dialoguesInPool(cfg.talk.pool), seededRng(`${s.seed}:talk`));
    this.vars = { kid: `${s.letter.name.toUpperCase()}, ${s.letter.age}` };
  }

  get active(): boolean {
    return this.dialogue.active || this.letterCard.open || this.picker.open || this.pending > 0;
  }

  /** The dialogues this house has shown so far (tests / debug). */
  get shown(): readonly string[] {
    return this.deck.used;
  }

  openLetter(onClose?: () => void): void {
    this.letterCard.show(this.s.letter, onClose);
  }

  openPicker(): void {
    this.picker.show(this.s.gifts, {
      onPlace: (g) => this.s.onGift(g),
      onLetter: () => {
        this.picker.suspend();
        this.openLetter(() => this.picker.resume());
      },
      onClose: () => undefined,
      wantedId: this.s.letter.wants,
    });
  }

  /** The kid's wake meter filled: after a short beat the dialogue opens instead of the alarm. */
  kidWoke(): void {
    if (this.stealth.locked || this.active) return;
    this.pendingDef = this.deck.next();
    this.pending = this.cfg.talk.delaySeconds;
    this.pops.show(this.cfg.text.kidTalk.wake, this.s.bed.x, 1.7, this.s.bed.z);
  }

  /** Debug: open any dialogue by id. `kid` applies its outcome to the stealth state as if the kid had woken. */
  openDialogue(id: string, kid = false): boolean {
    const def = dialogueById(id);
    if (!def || this.dialogue.active) return false;
    this.show(def, kid);
    return true;
  }

  /** Grandfather woke up (Kerala interior): opens a grandpa dialogue and invokes `onDone(outcome)`. */
  openGrandpa(onDone: (outcome: string) => void): boolean {
    if (this.stealth.locked || this.active) return false;
    const pool = dialoguesInPool('grandpa');
    if (pool.length === 0) return false;
    const def = pool[Math.floor(Math.random() * pool.length)]!;
    this.isKidTalk = false;
    this.dialogue.open({
      def,
      vars: this.vars,
      portrait: this.portraits.get(def.speaker.portrait, def.speaker.mood),
      onDone: (outcome) => {
        this.ctx.bus.emit('dialogue:done', { dialogueId: def.id, outcome, choice: def.choices.findIndex((c) => c.outcome === outcome) });
        onDone(outcome);
      },
    });
    return true;
  }

  private show(def: Dialogue, kid: boolean): void {
    this.isKidTalk = kid;
    this.dialogue.open({
      def, vars: this.vars, portrait: this.portraits.get(def.speaker.portrait, def.speaker.mood),
      onDone: (outcome) => this.done(def, outcome),
    });
  }

  private done(def: Dialogue, outcome: string): void {
    const bus = this.ctx.bus, T = this.cfg.text.kidTalk, b = this.s.bed;
    bus.emit('dialogue:done', { dialogueId: def.id, outcome, choice: def.choices.findIndex((c) => c.outcome === outcome) });
    if (!this.isKidTalk) {
      this.pops.show(`→ ${outcome}`, b.x, 1.7, b.z);
      return;
    }
    const fx = kidTalkEffect(outcome, { successWake: this.cfg.talk.successWake, okayWake: this.cfg.talk.okayWake, failWanted: this.cfg.kidWoke.wanted });
    this.stealth.resolveKidTalk(fx);
    this.pops.show(fx.outcome === 'success' ? T.success : fx.outcome === 'okay' ? T.okay : T.scream, b.x, 1.7, b.z);
  }

  /** The record for the chosen gift (also emitted as gift:chosen for the dawn summary). */
  recordGift(g: Gift): void {
    const rec = recordGift(this.s.houseId, this.s.letter, g);
    this.ctx.bus.emit('gift:chosen', { houseId: rec.houseId, kid: rec.kid, wantedId: rec.wantedId, gotId: rec.gotId, correct: rec.correct, line: rec.line });
  }

  /** Debug: the gift the kid really wants. */
  get wantedGift(): Gift | undefined {
    return giftById(this.s.letter.wants);
  }

  update(dt: number): void {
    // The parent caught Santa on the frame the kid woke: no talk over the BUSTED beat.
    if (this.stealth.locked) {
      this.pending = 0;
      this.pendingDef = null;
    }
    if (this.pending > 0) {
      this.pending -= dt;
      if (this.pending <= 0 && this.pendingDef) {
        const d = this.pendingDef;
        this.pendingDef = null;
        this.pending = 0;
        this.show(d, true);
      }
    }
    this.dialogue.update(dt);
  }

  dispose(): void {
    this.dialogue.dispose();
    this.letterCard.dispose();
    this.picker.close(false);
    this.picker.dispose();
  }
}
