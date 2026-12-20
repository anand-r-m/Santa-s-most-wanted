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

  constructor(ui: UIRoot, text: DuelsConfig['text'], name: string, private maxHp: number, onEscape: () => void) {
    this.layer = ui.layer('duel-hud');
    this.fill = h('span', { class: 'duel-hp-fill' });
    this.hpText = h('span', { class: 'duel-hp-text' });
    this.net = h('div', { class: 'duel-net' }, text.netted);
    this.escape = h('button', { class: 'duel-escape interactive', type: 'button' }, text.escape);
    this.escape.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      onEscape();
    });
    this.layer.append(
      h('div', { class: 'duel-enemy-bar' }, h('div', { class: 'duel-enemy-name' }, name), h('div', { class: 'duel-hp' }, this.fill, this.hpText)),
      this.net, this.escape);
    this.moveLayer = ui.layer('world-tags duel-move-layer');
    this.move = h('div', { class: 'duel-move' });
    this.moveLayer.append(this.move);
    this.setHp(maxHp);
    this.move.style.visibility = 'hidden';
  }

  setHp(hp: number): void {
    this.fill.style.width = `${Math.max(0, (hp / this.maxHp) * 100)}%`;
    this.hpText.textContent = `${Math.max(0, Math.ceil(hp))}/${this.maxHp}`;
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
