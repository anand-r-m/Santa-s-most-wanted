/**
 * World-anchored DOM for interiors (board 10): the kid's wake meter over the bed ("Zzz" + bar + tag,
 * "!!" once awake), short rising pops ("Nom! +½ cookie") and the G.A.S.T.-paper hint toast.
 */
import * as THREE from 'three';
import { h, type UIRoot } from './root';
import type { WakeState } from '../systems/wakeMeter';

const _v = new THREE.Vector3();
/** Margins (px) that keep a docked wake meter clear of the HUD and the touch controls. */
const DOCK = { x: 90, top: 150, bottom: 110 };

/** Place an element at a projected world point (anchored bottom-centre). False if off screen. */
export function placeAt(el: HTMLElement, layer: HTMLElement, x: number, y: number, z: number, camera: THREE.Camera): boolean {
  _v.set(x, y, z).project(camera);
  const off = _v.z > 1 || Math.abs(_v.x) > 1.2 || Math.abs(_v.y) > 1.2;
  el.style.visibility = off ? 'hidden' : 'visible';
  el.style.transform = `translate(${((_v.x + 1) / 2) * layer.clientWidth}px, ${((1 - _v.y) / 2) * layer.clientHeight}px) translate(-50%, -100%)`;
  return !off;
}

export interface WakeText { zzz: string; asleep: string; stirring: string; awake: string; woke: string }

export class WakeMeterUi {
  private layer: HTMLDivElement;
  private el: HTMLDivElement;
  private fill: HTMLSpanElement;
  private tag: HTMLSpanElement;
  private zzz: HTMLSpanElement;
  private state: WakeState | null = null;

  constructor(ui: UIRoot, private text: WakeText) {
    this.layer = ui.layer('world-tags wake-layer');
    this.fill = h('span', { class: 'wake-fill' });
    this.tag = h('span', { class: 'wake-tag' });
    this.zzz = h('span', { class: 'wake-zzz' }, text.zzz);
    this.el = h('div', { class: 'wake-meter' }, this.zzz, h('span', { class: 'wake-bar' }, this.fill), this.tag);
    this.layer.append(this.el);
    this.el.style.visibility = 'hidden'; // until the first update() places it
  }

  update(value: number, state: WakeState, x: number, y: number, z: number, camera: THREE.Camera): void {
    if (state !== this.state) {
      this.state = state;
      this.el.dataset.state = state;
      this.tag.textContent = state === 'awake' ? this.text.awake : state === 'stirring' ? this.text.stirring : this.text.asleep;
      this.zzz.textContent = state === 'awake' ? this.text.woke : this.text.zzz;
    }
    this.fill.style.width = `${Math.round(value * 100)}%`;
    // Off screen (zoomed in on Santa): dock the meter at the nearest screen edge so it stays readable.
    const on = placeAt(this.el, this.layer, x, y, z, camera);
    this.el.classList.toggle('docked', !on);
    const w = this.layer.clientWidth, hgt = this.layer.clientHeight;
    const sx = Math.min(w - DOCK.x, Math.max(DOCK.x, ((_v.x + 1) / 2) * w));
    // Over a bed near the top edge it must not cover the HUD either.
    const sy = Math.min(on ? hgt : hgt - DOCK.bottom, Math.max(DOCK.top, ((1 - _v.y) / 2) * hgt));
    this.el.style.visibility = 'visible';
    this.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
  }

  dispose(): void {
    this.layer.remove();
  }
}

/** Short pops that rise from a world point and fade (CSS animation), then remove themselves. */
export class WorldPops {
  private layer: HTMLDivElement;
  private items: { el: HTMLElement; p: THREE.Vector3; t: number }[] = [];

  constructor(ui: UIRoot) {
    this.layer = ui.layer('world-tags pop-layer');
  }

  show(text: string, x: number, y: number, z: number, cls = ''): void {
    const el = h('div', { class: `world-pop ${cls}` }, h('span', {}, text));
    this.layer.append(el);
    this.items.push({ el, p: new THREE.Vector3(x, y, z), t: 0 });
  }

  update(dt: number, camera: THREE.Camera): void {
    for (const it of this.items) {
      it.t += dt;
      placeAt(it.el, this.layer, it.p.x, it.p.y, it.p.z, camera);
    }
    this.items = this.items.filter((it) => (it.t < 1.4 ? true : (it.el.remove(), false)));
  }

  dispose(): void {
    this.layer.remove();
  }
}

/** G.A.S.T.-paper hint toast, top centre. */
export function mountHintToast(ui: UIRoot): { show(text: string, seconds: number): void; dispose(): void } {
  const layer = ui.layer('hint-toast-layer');
  const el = h('div', { class: 'hint-toast' });
  layer.append(el);
  let timer = 0;
  return {
    show(text, seconds) {
      el.textContent = text;
      el.classList.add('on');
      clearTimeout(timer);
      timer = window.setTimeout(() => el.classList.remove('on'), seconds * 1000);
    },
    dispose() {
      clearTimeout(timer);
      layer.remove();
    },
  };
}
