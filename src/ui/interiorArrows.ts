import * as THREE from 'three';
import type { InputMode } from '../core/input/mode';
import type { Inset } from '../systems/deliveryConfig';
import { edgeMarker } from './edgeArrow';
import { h, type UIRoot } from './root';

const v = new THREE.Vector3();

/** One edge-of-screen arrow for the current interior objective (letter → tree → fireplace) when it is off screen. */
export class ObjectiveArrow {
  private layer: HTMLElement;
  private el: HTMLElement;
  private dist: HTMLElement;
  private offMode: () => void;

  constructor(ui: UIRoot, mode: InputMode, size: number, private unit: string, desktop: Inset, touch: Inset) {
    this.layer = ui.layer('offscreen');
    this.dist = h('span', { class: 'ind-dist' });
    this.el = h('div', { class: 'ind' }, h('div', { class: 'ind-arrow' }), this.dist);
    this.el.style.setProperty('--ind-size', `${size}px`);
    this.el.hidden = true;
    this.layer.append(this.el);
    const apply = () => {
      const i = mode.kind === 'touch' ? touch : desktop;
      for (const k of ['top', 'right', 'bottom', 'left'] as const) this.layer.style.setProperty(`--ind-${k}`, `${i[k]}px`);
    };
    apply();
    this.offMode = mode.onChange(apply);
  }

  /** `target` null = nothing to point at. (px, pz) = Santa, for the distance. */
  update(camera: THREE.Camera, target: { x: number; y: number; z: number } | null, px: number, pz: number): void {
    const box = this.layer.getBoundingClientRect();
    if (!target || box.width === 0) return void (this.el.hidden = true);
    camera.updateMatrixWorld();
    v.set(target.x, target.y, target.z).project(camera);
    const m = edgeMarker(((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight, box);
    if (!m) return void (this.el.hidden = true);
    this.el.hidden = false;
    this.el.style.transform = `translate(${m.x - box.left}px, ${m.y - box.top}px)`;
    (this.el.firstElementChild as HTMLElement).style.transform = `rotate(${m.angle}rad)`;
    this.dist.textContent = `${Math.round(Math.hypot(target.x - px, target.z - pz))}${this.unit}`;
  }

  dispose(): void {
    this.offMode();
    this.layer.remove();
  }
}
