/**
 * Combat DOM: the desktop ability bar (board 19 pin 7: keycaps J · Shift · 1 2 3, cooldown sweep + seconds), the same
 * sweep on the touch thumb-arc buttons, a "ready" flash, a greyed-out state and the big "HO HO HO!" text.
 * Pure DOM; the DuelScene mounts it (combat exists only in duels) and feeds it numbers every frame.
 */
import type { InputMode } from '../core/input/mode';
import { abilityInfo, type AbilitiesConfig, type AbilityId } from '../systems/combat/combatConfig';
import { h, type UIRoot } from './root';

export type SlotId = 'attack' | 'dash' | 'ability1' | 'ability2' | 'ability3';
export interface SlotState {
  /** Seconds left (0 = ready). */
  remaining: number;
  /** 1 just used → 0 ready. */
  fraction: number;
}
export type SlotStates = Record<SlotId, SlotState>;

const SLOTS: { id: SlotId; key: string }[] = [
  { id: 'attack', key: 'J' },
  { id: 'dash', key: '⇧' },
  { id: 'ability1', key: '1' },
  { id: 'ability2', key: '2' },
  { id: 'ability3', key: '3' },
];
/** Combat is off indoors; the dash still works (it is movement). */
const COMBAT_SLOTS = new Set<SlotId>(['attack', 'ability1', 'ability2', 'ability3']);

/** A cooldown overlay on any button: conic sweep + seconds. */
class Badge {
  private sweep = h('span', { class: 'cd-sweep' });
  private num = h('span', { class: 'cd-num' });
  private last = 0;
  private flashT = 0;

  constructor(readonly host: HTMLElement, private flashSeconds: number) {
    host.append(this.sweep, this.num);
  }

  dispose(): void {
    this.sweep.remove();
    this.num.remove();
    this.host.classList.remove('cd-active', 'cd-off', 'cd-ready');
  }

  set(s: SlotState, dt: number, off: boolean): void {
    const cooling = s.remaining > 0;
    this.host.classList.toggle('cd-active', cooling);
    this.host.classList.toggle('cd-off', off);
    this.sweep.style.setProperty('--p', String(s.fraction));
    this.num.textContent = cooling ? (s.remaining >= 10 ? String(Math.ceil(s.remaining)) : s.remaining.toFixed(1)) : '';
    if (this.last > 0 && !cooling && !off) this.flashT = this.flashSeconds;
    this.last = s.remaining;
    this.flashT = Math.max(0, this.flashT - dt);
    this.host.classList.toggle('cd-ready', this.flashT > 0);
  }
}

export class CombatUi {
  private bar: HTMLDivElement | null = null;
  private barLayer: HTMLDivElement | null = null;
  private badges = new Map<SlotId, Badge>();
  private touchBadges = new Map<SlotId, Badge>();
  private offMode: () => void;
  private bigLayer: HTMLDivElement;
  private bigEl: HTMLDivElement;
  private bigTimer = 0;
  private superSlot: HTMLElement | null = null;
  private superValue = 0;
  private superReady = false;

  constructor(private ui: UIRoot, private mode: InputMode, private cfg: AbilitiesConfig, private loadout: AbilityId[], private superLabel = '') {
    this.bigLayer = ui.layer('combat-big');
    this.bigEl = h('div', { class: 'combat-big-text' });
    this.bigLayer.append(this.bigEl);
    this.mountBar();
    this.offMode = mode.onChange(() => this.mountBar());
  }

  private mountBar(): void {
    this.barLayer?.remove();
    this.barLayer = null;
    this.bar = null;
    this.badges.clear();
    if (this.mode.kind === 'touch') return;
    const slotAbility = (id: SlotId) => (id.startsWith('ability') ? abilityInfo(this.cfg, this.loadout[Number(id.slice(7)) - 1]!) : null);
    const label = (id: SlotId) => (id === 'attack' ? this.cfg.ui.attackLabel : id === 'dash' ? this.cfg.ui.dashLabel : slotAbility(id)!.label);
    const icon = (id: SlotId) => (id === 'attack' ? '🍬' : id === 'dash' ? '💨' : slotAbility(id)!.icon);
    this.barLayer = this.ui.layer('ability-bar-layer');
    this.bar = h('div', { class: 'ability-bar' });
    for (const s of SLOTS) {
      const slot = h('div', { class: `ab-slot ab-${s.id}`, 'data-slot': s.id },
        h('span', { class: 'ab-icon' }, icon(s.id)), h('span', { class: 'ab-label' }, label(s.id)), h('span', { class: 'key ab-key' }, s.key));
      this.badges.set(s.id, new Badge(slot, this.cfg.ui.readyFlashSeconds));
      this.bar.append(slot);
    }
    this.superSlot = h('div', { class: 'ab-slot ab-super', 'data-slot': 'super' },
      h('span', { class: 'ab-icon' }, '🦌'), h('span', { class: 'ab-label' }, this.superLabel), h('span', { class: 'key ab-key' }, 'Q'));
    this.bar.append(this.superSlot);
    this.setSuper(this.superValue, this.superReady);
    this.barLayer.append(this.bar);
  }

  /** Touch buttons are (re)mounted by the scene; find them by data-action and decorate them once. */
  private syncTouch(): void {
    if (this.mode.kind !== 'touch') {
      for (const b of this.touchBadges.values()) b.dispose();
      this.touchBadges.clear();
      return;
    }
    for (const s of SLOTS) {
      const cur = this.touchBadges.get(s.id);
      if (cur && cur.host.isConnected) continue;
      const el = this.ui.el.querySelector<HTMLElement>(`.tc-btn[data-action="${s.id}"]`);
      if (el) this.touchBadges.set(s.id, new Badge(el, this.cfg.ui.readyFlashSeconds));
      else this.touchBadges.delete(s.id);
    }
  }

  /** Christmas Spirit: the Q slot glows and the touch button appears only when the meter is full. */
  setSuper(value: number, ready: boolean): void {
    this.superValue = value;
    this.superReady = ready;
    this.superSlot?.classList.toggle('ready', ready);
    this.touchSuper()?.classList.toggle('tc-hidden', !ready);
  }

  private touchSuper(): HTMLElement | null {
    return this.ui.el.querySelector<HTMLElement>('.tc-btn[data-action="super"]');
  }

  /** `indoors`: attack + abilities greyed out. */
  update(dt: number, st: SlotStates, indoors: boolean): void {
    this.syncTouch();
    for (const map of [this.badges, this.touchBadges]) {
      for (const [id, b] of map) b.set(st[id], dt, indoors && COMBAT_SLOTS.has(id));
    }
    if (this.bigTimer > 0) {
      this.bigTimer -= dt;
      if (this.bigTimer <= 0) this.bigEl.classList.remove('on');
    }
  }

  /** Big comic text in the middle of the screen ("HO HO HO!"). */
  big(text: string, seconds = 0.9): void {
    this.bigEl.textContent = text;
    this.bigEl.classList.remove('on');
    void this.bigEl.offsetWidth; // restart the animation
    this.bigEl.classList.add('on');
    this.bigTimer = seconds;
  }

  dispose(): void {
    this.offMode();
    this.touchSuper()?.classList.add('tc-hidden');
    for (const b of this.touchBadges.values()) b.dispose();
    this.barLayer?.remove();
    this.bigLayer.remove();
  }
}
