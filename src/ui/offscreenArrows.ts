import * as THREE from 'three';
import type { InputMode } from '../core/input/mode';
import type { DeliveryConfig, Inset } from '../systems/deliveryConfig';
import type { DeliveryState } from '../systems/deliveryState';
import type { MarkerSite } from '../entities/targetMarkers';
import { edgeMarker } from './edgeArrow';
import { h, type UIRoot } from './root';

const v = new THREE.Vector3();

/** Edge-of-screen arrows pointing at the nearest undelivered houses (with a distance). */
export class OffscreenArrows {
  private layer: HTMLElement;
  private items: { el: HTMLElement; dist: HTMLElement }[] = [];
  private offMode: () => void;

  constructor(ui: UIRoot, mode: InputMode, private cfg: DeliveryConfig, private sites: MarkerSite[], private state: DeliveryState) {
    this.layer = ui.layer('offscreen');
    for (let i = 0; i < cfg.offscreen.count; i++) {
      const dist = h('span', { class: 'ind-dist' });
      const el = h('div', { class: 'ind' },
        h('div', { class: 'ind-arrow' }),
        dist);
      el.style.setProperty('--ind-size', `${cfg.offscreen.arrowSize}px`);
      el.hidden = true;
      this.layer.append(el);
      this.items.push({ el, dist });
    }
    const apply = () => this.setInset(mode.kind === 'touch' ? cfg.offscreen.insetTouch : cfg.offscreen.insetDesktop);
    apply();
    this.offMode = mode.onChange(apply);
  }

  private setInset(i: Inset): void {
    const s = this.layer.style;
    s.setProperty('--ind-top', `${i.top}px`);
    s.setProperty('--ind-right', `${i.right}px`);
    s.setProperty('--ind-bottom', `${i.bottom}px`);
    s.setProperty('--ind-left', `${i.left}px`);
  }

  update(camera: THREE.Camera, px: number, pz: number): void {
    const box = this.layer.firstElementChild ? this.layer.getBoundingClientRect() : null;
    if (!box || box.width === 0) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    camera.updateMatrixWorld();
    const pending = this.sites
      .filter((s) => this.state.get(s.id) === 'pending')
      .map((s) => ({ s, d: Math.hypot(s.x - px, s.z - pz) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, this.items.length);
    this.items.forEach((it, i) => {
      const p = pending[i];
      if (!p) return void (it.el.hidden = true);
      v.set(p.s.x, p.s.y, p.s.z).project(camera);
      const sx = ((v.x + 1) / 2) * vw;
      const sy = ((1 - v.y) / 2) * vh;
      const m = edgeMarker(sx, sy, box);
      if (!m) return void (it.el.hidden = true);
      it.el.hidden = false;
      // Positions are relative to the layer, which starts at (box.left, box.top).
      it.el.style.transform = `translate(${m.x - box.left}px, ${m.y - box.top}px)`;
      (it.el.firstElementChild as HTMLElement).style.transform = `rotate(${m.angle}rad)`;
      it.dist.textContent = `${Math.round(p.d)}${this.cfg.text.distanceUnit}`;
    });
  }

  /** Hide the whole layer (Santa is inside a house). */
  setHidden(on: boolean): void {
    this.layer.style.display = on ? 'none' : '';
  }

  dispose(): void {
    this.offMode();
    this.layer.remove();
  }
}
