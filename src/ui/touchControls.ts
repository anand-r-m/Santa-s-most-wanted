import type { Action, Input } from '../core/input/input';
import { joystickVector } from '../core/input/joystick';
import type { EventBus } from '../core/events';
import type { PlayerConfig } from '../entities/playerConfig';
import type { UiText } from './uiText';
import { h, type UIRoot } from './root';

interface BtnDef {
  action: Action;
  label: string;
  size: number;
  /** Angle (deg) around the attack button; 180 = straight left, 90 = straight up. */
  angle: number;
  radius: number;
  cls: string;
  contextual?: boolean;
}

/** Thumb arc around the attack button (STYLE/board 19: attack 80, dash + 2 abilities 56, 3rd ability 48). */
const ARC: BtnDef[] = [
  { action: 'dash', label: 'DASH', size: 56, angle: 180, radius: 108, cls: 'tc-kraft' },
  { action: 'ability1', label: '1', size: 56, angle: 150, radius: 108, cls: 'tc-kraft' },
  { action: 'ability2', label: '2', size: 56, angle: 120, radius: 108, cls: 'tc-kraft' },
  { action: 'ability3', label: '3', size: 48, angle: 90, radius: 108, cls: 'tc-kraft tc-small' },
  { action: 'interact', label: 'USE', size: 56, angle: 58, radius: 108, cls: 'tc-gold', contextual: true },
];
const ATTACK_SIZE = 80;
const ATTACK_RIGHT = 100;
const ATTACK_BOTTOM = 84;
/** Christmas Spirit: above the arc (centre from the bottom-right corner). CombatUi shows it when the meter is full. */
const SUPER = { size: 72, right: 110, bottom: 262 };

/** Floating joystick (lower-left zone) + thumb-arc action buttons + pause. Writes into Input only. */
export function mountTouchControls(ui: UIRoot, input: Input, bus: EventBus, cfg: PlayerConfig, text: UiText): () => void {
  const layer = ui.layer('touch-controls');
  const zone = h('div', { class: 'tc-zone interactive' });
  const base = h('div', { class: 'tc-base' }, h('div', { class: 'tc-knob' }));
  const knob = base.firstElementChild as HTMLElement;
  zone.append(base);
  layer.append(zone);

  const R = cfg.touch.joystickRadius;
  let activeId = -1;
  let ox = 0;
  let oy = 0;
  const place = (el: HTMLElement, x: number, y: number) => (el.style.transform = `translate(${x}px, ${y}px)`);

  zone.addEventListener('pointerdown', (e) => {
    if (activeId !== -1 || e.pointerType === 'mouse') return;
    activeId = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    const r = zone.getBoundingClientRect();
    ox = e.clientX - r.left;
    oy = e.clientY - r.top;
    base.style.left = `${ox}px`;
    base.style.top = `${oy}px`;
    base.classList.add('on');
    place(knob, 0, 0);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activeId) return;
    const r = zone.getBoundingClientRect();
    let dx = e.clientX - r.left - ox;
    let dy = e.clientY - r.top - oy;
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    place(knob, dx, dy);
    const v = joystickVector(dx, dy, R, cfg.touch.deadzone);
    input.setVirtualAxis(v.x, v.y);
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== activeId) return;
    activeId = -1;
    base.classList.remove('on');
    input.setVirtualAxis(0, 0);
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);

  const makeBtn = (action: Action, label: string, size: number, cls: string): HTMLButtonElement => {
    const b = h('button', { class: `tc-btn ${cls}`, type: 'button', 'aria-label': action, 'data-action': action }, label);
    b.style.width = b.style.height = `${size}px`;
    let id = -1;
    b.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      id = e.pointerId;
      b.setPointerCapture(e.pointerId);
      b.classList.add('down');
      input.setVirtual(action, true);
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      b.classList.remove('down');
      input.setVirtual(action, false);
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up); // a button that hides itself while held (super) must not stick
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  };

  const attack = makeBtn('attack', text.touch.attack, ATTACK_SIZE, 'tc-red');
  placeFromCorner(attack, ATTACK_SIZE, ATTACK_RIGHT, ATTACK_BOTTOM);
  layer.append(attack);
  let interact: HTMLButtonElement | null = null;
  for (const d of ARC) {
    const label = d.action === 'dash' ? text.touch.dash : d.action === 'interact' ? text.touch.interact : d.label;
    const b = makeBtn(d.action, label, d.size, d.cls);
    const rad = (d.angle * Math.PI) / 180;
    const cx = ATTACK_RIGHT - Math.cos(rad) * d.radius; // distance of the centre from the right edge
    const cy = ATTACK_BOTTOM + Math.sin(rad) * d.radius;
    placeFromCorner(b, d.size, cx, cy);
    if (d.contextual) {
      b.classList.add('tc-hidden');
      interact = b;
    }
    layer.append(b);
  }
  const superBtn = makeBtn('super', '🦌', SUPER.size, 'tc-gold tc-super duel-only tc-hidden');
  placeFromCorner(superBtn, SUPER.size, SUPER.right, SUPER.bottom);
  layer.append(superBtn);
  const pause = makeBtn('pause', text.touch.pause, 48, 'tc-kraft tc-pause');
  layer.append(pause);

  const offPrompt = bus.on('interact:prompt', (p) => interact?.classList.toggle('tc-hidden', p === null));

  return () => {
    offPrompt();
    input.setVirtualAxis(0, 0);
    for (const d of ARC) input.setVirtual(d.action, false);
    input.setVirtual('attack', false);
    input.setVirtual('super', false);
    layer.remove();
  };
}

/** Position a button by its centre's distance from the bottom-right corner (CSS honours safe-area insets). */
function placeFromCorner(el: HTMLElement, size: number, rightC: number, bottomC: number): void {
  el.style.right = `calc(env(safe-area-inset-right, 0px) + ${rightC - size / 2}px)`;
  el.style.bottom = `calc(env(safe-area-inset-bottom, 0px) + ${bottomC - size / 2}px)`;
}
