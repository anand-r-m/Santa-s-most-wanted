/** Duel HUD: the enemy's name + HP bar (top), the floating move name, the net prompt and the ESCAPE button. */
import * as THREE from 'three';
import type { DuelsConfig } from '../systems/duel/duelConfig';
import { placeAt } from './worldTags';
import { h, type UIRoot } from './root';

export class DuelHud {
  private layer: HTMLDivElement;
  private fill: HTMLElement;
  private hpText: HTMLElement;
  private move: HTMLElement;
  private net: HTMLElement;
  private moveLayer: HTMLDivElement;
  private escape: HTMLButtonElement;
  private escShown = false;
  private barkEl: HTMLElement | null = null;
  private barkLeft = 0;
  private phaseTag: HTMLElement | null = null;
  private spirit: HTMLElement | null = null;
  private spiritFill: HTMLElement | null = null;
  private hint: HTMLElement | null = null;

  constructor(ui: UIRoot, text: DuelsConfig['text'], name: string, private maxHp: number, onEscape: () => void, isBoss = false) {
    this.layer = ui.layer('duel-hud');
    this.fill = h('span', { class: 'duel-hp-fill' });
    this.hpText = h('span', { class: 'duel-hp-text' });
    this.net = h('div', { class: 'duel-net' }, text.netted);
    this.escape = h('button', { class: 'duel-escape interactive', type: 'button' }, text.escape);
    this.escape.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      onEscape();
    });
    const hpBar = h('div', { class: 'duel-hp' }, this.fill, this.hpText);
    if (isBoss) {
      hpBar.style.position = 'relative';
      hpBar.style.width = 'min(420px, 78vw)';
      for (const pct of ['33.3%', '66.6%']) {
        const tick = h('span', { class: 'boss-phase-tick' });
        tick.style.cssText = `position:absolute;top:0;bottom:0;left:${pct};width:2px;background:rgba(15,22,48,0.85);pointer-events:none;z-index:2;`;
        hpBar.append(tick);
      }
      this.phaseTag = h('span', { class: 'boss-phase-tag' }, ' · P1');
      this.barkEl = h('div', { class: 'boss-bark' });
      this.barkEl.style.cssText = 'position:fixed;top:86px;left:50%;transform:translateX(-50%);background:#FFF8E7;color:#141A33;border:2px solid #141A33;border-radius:12px;padding:6px 14px;font-weight:800;font-size:14px;max-width:85vw;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.35);opacity:0;transition:opacity 0.2s;pointer-events:none;z-index:20;';
    }
    const nameEl = h('div', { class: 'duel-enemy-name' }, name);
    if (this.phaseTag) nameEl.append(this.phaseTag);
    this.layer.append(
      h('div', { class: 'duel-enemy-bar' }, nameEl, hpBar),
      this.net, this.escape,
      ...(this.barkEl ? [this.barkEl] : []));
    this.moveLayer = ui.layer('world-tags duel-move-layer');
    this.move = h('div', { class: 'duel-move' });
    this.moveLayer.append(this.move);
    this.setHp(maxHp);
    this.move.style.visibility = 'hidden';
  }

  /** The Christmas Spirit meter, under Santa's cookies. */
  mountSpirit(label: string): void {
    this.spiritFill = h('span', { class: 'duel-spirit-fill' });
    this.spirit = h('div', { class: 'duel-spirit' }, this.spiritFill, h('span', { class: 'duel-spirit-label' }, label));
    this.layer.append(this.spirit);
  }

  setSpirit(value: number): void {
    if (!this.spirit || !this.spiritFill) return;
    this.spiritFill.style.width = `${Math.min(1, Math.max(0, value)) * 100}%`;
    this.spirit.classList.toggle('full', value >= 1);
  }

  /** A short note at the bottom centre; null hides it. */
  setHint(text: string | null): void {
    if (!this.hint) this.layer.append((this.hint = h('div', { class: 'duel-hint' })));
    if (text) this.hint.textContent = text;
    this.hint.classList.toggle('on', !!text);
  }

  setHp(hp: number): void {
    this.fill.style.width = `${Math.max(0, (hp / this.maxHp) * 100)}%`;
    this.hpText.textContent = `${Math.max(0, Math.ceil(hp))}/${this.maxHp}`;
  }

  setPhase(phase: 1 | 2 | 3): void {
    if (this.phaseTag) this.phaseTag.textContent = ` · P${phase}`;
  }

  setBark(text: string, seconds = 2.6): void {
    if (!this.barkEl) return;
    this.barkEl.textContent = text;
    this.barkEl.style.opacity = '1';
    this.barkLeft = seconds;
  }

  tick(dt: number): void {
    if (this.barkLeft > 0) {
      this.barkLeft -= dt;
      if (this.barkLeft <= 0 && this.barkEl) this.barkEl.style.opacity = '0';
    }
  }

  setEscape(show: boolean): void {
    if (show === this.escShown) return;
    this.escShown = show;
    this.escape.classList.toggle('on', show);
  }

  setNet(on: boolean): void {
    this.net.classList.toggle('on', on);
  }

  /** The move name floats over the enemy while it winds up / attacks. */
  setMove(name: string | null, active: boolean, x: number, y: number, z: number, camera: THREE.Camera): void {
    if (!name) {
      this.move.style.visibility = 'hidden';
      return;
    }
    this.move.textContent = name;
    this.move.classList.toggle('active', active);
    placeAt(this.move, this.moveLayer, x, y, z, camera);
  }

  dispose(): void {
    this.layer.remove();
    this.moveLayer.remove();
  }
}
