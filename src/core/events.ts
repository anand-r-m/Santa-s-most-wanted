/** Typed event bus. Entities and systems talk through this, never by importing each other. */

import type { FlowEvent, FlowState } from './gameFlow';
import type { DifficultyId } from '../systems/difficulty';

export type SceneId =
  | 'title' | 'intro' | 'credits' | 'home' | 'exterior' | 'interior' | 'duel' | 'boss' | 'summary' | 'draft' | 'ending' | 'gallery';

export interface SettingsPatch {
  musicVolume?: number;
  sfxVolume?: number;
  outline?: boolean;
  reduceShake?: boolean;
  showHints?: boolean;
  difficulty?: DifficultyId;
}

export interface GameEvents {
  /** Replace the whole scene stack. */
  'scene:change': { to: SceneId; params?: Record<string, unknown> };
  /** Open a scene on top; the current one is suspended (kept in memory, only `background(dt)` runs). */
  'scene:push': { to: SceneId; params?: Record<string, unknown> };
  /** Close the top scene; the one below resumes with `result`. Applied at the start of the next frame. */
  'scene:pop': { result?: Record<string, unknown> };
  /** Game flow (core/gameFlow.ts): scenes ask for transitions with `flow:event`, the flow announces the new state. */
  'flow:event': FlowEvent;
  'flow:state': FlowState;
  'settings:changed': SettingsPatch;
  'player:moved': { x: number; z: number };
  'player:dashed': { x: number; z: number };
  /** Rooftop jump / zipline started and landed (SFX + landing camera nudge). */
  'player:jumped': { kind: 'jump' | 'zipline' };
  'player:landed': { x: number; z: number };
  /** Santa boards / leaves a Kerala ferry (no footsteps while riding; water laps). */
  'player:ferry': { riding: boolean };
  'player:damaged': { amount: number; hp: number; source: string };
  'player:spotted': { enemyId: string; enemyType: string };
  /** An enemy caught Santa. The stealth loop freezes play, then shows the arrest screen. */
  'player:arrested': { enemyType: string; enemyId: string };
  /** Raise (or lower) the Wanted meter. Spottings, traps, failed riddles (M7), woken kids (M5)… */
  'wanted:add': { amount: number; source: string };
  'wanted:changed': { level: number; prev: number };
  'noise:emitted': { x: number; z: number; radius: number; source: string };
  'interact:prompt': { label: string; key: string } | null;
  /** Santa starts delivering to a house. The exterior's ChimneyTrip drops him into the interior; it emits delivery:complete when he is back out. */
  'delivery:start': { houseId: string };
  'delivery:complete': { houseId: string };
  /** Santa is down the chimney: the exterior pushes the interior scene. */
  'interior:enter': { houseId: string };
  /** Santa read the kid's letter (required before the gift can go under the tree). M7 builds the gift choice on it. */
  'interior:letterRead': { houseId: string; letterId: string };
  'interior:giftPlaced': { houseId: string };
  /** Santa picked a gift at the tree (right or wrong; no penalty, it goes to the dawn summary). `line` = the funny summary line. */
  'gift:chosen': { houseId: string; kid: string; wantedId: string; gotId: string; correct: boolean; line: string };
  /** A dialogue finished (any scene). `outcome` = the chosen choice's outcome id, or 'done' for a line-only dialogue. */
  'dialogue:done': { dialogueId: string; outcome: string; choice: number };
  /** Santa asked to open a locked chimney (DeliverySystem → the riddle lock). */
  'lock:open': { houseId: string };
  'lock:riddle': { houseId: string; riddleId: string; n: number; total: number };
  'lock:wrong': { houseId: string; reason: 'wrong' | 'timeout' };
  'lock:solved': { houseId: string };
  /** Santa backed off without answering (no penalty). */
  'lock:cancel': { houseId: string };
  /** Santa climbed out (the interior pops; the exterior plays the climb-out, then delivery:complete). */
  'interior:exit': { houseId: string };
  /** The kid's wake meter filled: the kid sits up and the talk-your-way-out dialogue opens (a fail = Wanted +2 and the parent searches). */
  'interior:kidWoke': { houseId: string };
  /** Milk & cookies etc. The exterior's CombatLoop owns health: it applies this and re-announces `player:health`. */
  'player:healed': { amount: number; source: string };
  /** Santa's cookies changed (damage, heal, refill). The HUD follows this. */
  'player:health': { hp: number; max: number };
  /** Santa swung the candy cane (combo step 1..3). SFX hook. */
  'combat:swing': { combo: number };
  /** Something got hit in a duel. `kind`: melee / snowball / coal / hohoho / swipe / charge / form / net. SFX hook. */
  'combat:hit': { x: number; z: number; kind: string; targetId: string };
  /** A duel began / ended (outcome: win / lose / escape). SFX + music hooks. */
  'duel:start': { enemyId: string; duelId: string };
  'duel:end': { outcome: 'win' | 'lose' | 'escape'; enemyId: string };
  /** An enemy wound up a named move (SFX hook; the name floats over its head). */
  'duel:telegraph': { move: string; /** move id / kind from duels.json (audio picks the sound by them) */ moveId: string; kind: string };
  'boss:music': { active: boolean; phase: 1 | 2 | 3 };
  'boss:phase': { phase: 1 | 2 | 3 };
  /** An elf was untied in the North Pole yard (counts toward the ending results). */
  'elf:rescued': { elfId: string };
  'combat:defeated': { x: number; z: number; enemyId: string };
  /** After the system accepted delivery:complete. */
  'delivery:done': { houseId: string; giftsLeft: number; total: number };
  'dawn:tick': { secondsLeft: number };
  'dawn:reached': Record<string, never>;
  'region:complete': { secondsLeft: number; delivered: number; total: number };
  'region:failed': { reason: 'dawn' };
  /** Duels: the Christmas Spirit super was pressed (Q / right-click / the big touch button). */
  'input:super': Record<string, never>;
  'input:attack': Record<string, never>;
  'input:ability': { slot: 1 | 2 | 3 };
  'input:interact': Record<string, never>;
  'ability:used': { id: string; cooldown: number };
  /** An ability was pressed but is cooling down / disabled (SFX hook). */
  'ability:denied': { id: string };
  /** Play an audio.json sfx id (or 'stinger.<key>'). `at` = world position for spatial sounds. */
  'audio:play': { id: string; at?: { x: number; z: number } };
  /** A modal UI (dialogue, riddle) opened/closed: the music ducks while any `source` is on. */
  'audio:duck': { source: string; on: boolean };
}

export type EventKey = keyof GameEvents;
export type Handler<K extends EventKey> = (payload: GameEvents[K]) => void;

export class EventBus {
  private handlers = new Map<EventKey, Set<Handler<never>>>();
  /** Sees every event before its handlers (the crash recorder's event ring). */
  tap: ((key: EventKey, payload: unknown) => void) | null = null;

  /** Subscribe; returns an unsubscribe function. */
  on<K extends EventKey>(key: K, fn: Handler<K>): () => void {
    let set = this.handlers.get(key);
    if (!set) {
      set = new Set();
      this.handlers.set(key, set);
    }
    set.add(fn as Handler<never>);
    return () => this.off(key, fn);
  }

  once<K extends EventKey>(key: K, fn: Handler<K>): () => void {
    const off = this.on(key, (p) => {
      off();
      fn(p);
    });
    return off;
  }

  off<K extends EventKey>(key: K, fn: Handler<K>): void {
    this.handlers.get(key)?.delete(fn as Handler<never>);
  }

  emit<K extends EventKey>(key: K, payload: GameEvents[K]): void {
    this.tap?.(key, payload);
    const set = this.handlers.get(key);
    if (!set) return;
    for (const fn of [...set]) (fn as Handler<K>)(payload);
  }

  /** Remove every handler (or every handler of one key). Called on scene change. */
  clear(key?: EventKey): void {
    if (key) this.handlers.delete(key);
    else this.handlers.clear();
  }

  count(key: EventKey): number {
    return this.handlers.get(key)?.size ?? 0;
  }

  /** Every live handler (debug overlay: should not grow across retries). */
  total(): number {
    let n = 0;
    for (const s of this.handlers.values()) n += s.size;
    return n;
  }
}
