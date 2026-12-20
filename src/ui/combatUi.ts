/**
 * Combat DOM: the desktop ability bar (board 19 pin 7: keycaps J · Shift · 1 2 3, cooldown sweep + seconds), the same
 * sweep on the touch thumb-arc buttons, a "ready" flash, greyed-out state indoors, enemy HP pips and the big
 * "HO HO HO!" text. Pure DOM; the CombatLoop feeds it numbers every frame.
 */
import * as THREE from 'three';
import type { InputMode } from '../core/input/mode';
import type { AbilitiesConfig } from '../systems/combat/combatConfig';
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
  private pipLayer: HTMLDivElement;
  private pips = new Map<string, HTMLDivElement>();
  private bigLayer: HTMLDivElement;
  private bigEl: HTMLDivElement;
  private bigTimer = 0;
  private v = new THREE.Vector3();

  constructor(private ui: UIRoot, private mode: InputMode, private cfg: AbilitiesConfig) {
    this.pipLayer = ui.layer('enemy-pips');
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
    const label = (id: SlotId) =>
      id === 'attack' ? this.cfg.ui.attackLabel : id === 'dash' ? this.cfg.ui.dashLabel
        : id === 'ability1' ? this.cfg.snowball.label : id === 'ability2' ? this.cfg.coalBomb.label : this.cfg.hoHoHo.label;
    const icon = (id: SlotId) =>
      id === 'attack' ? '🍬' : id === 'dash' ? '💨' : id === 'ability1' ? this.cfg.snowball.icon : id === 'ability2' ? this.cfg.coalBomb.icon : this.cfg.hoHoHo.icon;
    this.barLayer = this.ui.layer('ability-bar-layer');
    this.bar = h('div', { class: 'ability-bar' });
    for (const s of SLOTS) {
      const slot = h('div', { class: `ab-slot ab-${s.id}`, 'data-slot': s.id },
        h('span', { class: 'ab-icon' }, icon(s.id)), h('span', { class: 'ab-label' }, label(s.id)), h('span', { class: 'key ab-key' }, s.key));
      this.badges.set(s.id, new Badge(slot, this.cfg.ui.readyFlashSeconds));
      this.bar.append(slot);
    }
    this.barLayer.append(this.bar);
  }

  /** Touch buttons are (re)mounted by the scene; find them by data-action and decorate them once. */
  private syncTouch(): void {
    if (this.mode.kind !== 'touch') {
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

  /** HP pips over an enemy's head: only for enemies that have been hit. */
  setPips(id: string, hp: number, max: number, show: boolean, x: number, y: number, z: number, camera: THREE.Camera): void {
    let el = this.pips.get(id);
    if (!show) {
      if (el) el.style.display = 'none';
      return;
    }
    if (!el) {
      el = h('div', { class: 'enemy-pips' });
      for (let i = 0; i < max; i++) el.append(h('span', { class: 'pip' }));
      this.pipLayer.append(el);
      this.pips.set(id, el);
    }
    el.style.display = '';
    el.childNodes.forEach((n, i) => (n as HTMLElement).classList.toggle('lost', i >= hp));
    this.v.set(x, y, z).project(camera);
    const off = this.v.z > 1 || Math.abs(this.v.x) > 1.2 || Math.abs(this.v.y) > 1.2;
    el.style.visibility = off ? 'hidden' : 'visible';
    el.style.transform = `translate(${((this.v.x + 1) / 2) * this.pipLayer.clientWidth}px, ${((1 - this.v.y) / 2) * this.pipLayer.clientHeight}px) translate(-50%, -100%)`;
  }

  setHidden(on: boolean): void {
    this.pipLayer.style.display = on ? 'none' : '';
  }

  dispose(): void {
    this.offMode();
    this.barLayer?.remove();
    this.pipLayer.remove();
    this.bigLayer.remove();
  }
}
