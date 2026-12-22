/** Red edge-of-screen markers for enemies that are chasing or searching for Santa off screen. Faster pulse = closer. */
import * as THREE from 'three';
import type { ExteriorConfig } from '../systems/exteriorConfig';
import { edgeMarker } from './edgeArrow';
import { h, type UIRoot } from './root';

export interface Threat { x: number; z: number; state: string; active: boolean }

const v = new THREE.Vector3();

/** Pulses per second at distance `d`. */
export function pulseHz(d: number, c: ExteriorConfig['threats']): number {
  const k = Math.min(1, Math.max(0, (c.farMeters - d) / (c.farMeters - c.nearMeters)));
  return c.farHz + (c.nearHz - c.farHz) * k;
}

/** The hunters worth a marker, nearest first. */
export function huntersOf<T extends Threat>(list: readonly T[], px: number, pz: number): { e: T; d: number }[] {
  return list
    .filter((e) => e.active && (e.state === 'chase' || e.state === 'search'))
    .map((e) => ({ e, d: Math.hypot(e.x - px, e.z - pz) }))
    .sort((a, b) => a.d - b.d);
}

export class ThreatArrows {
  private layer: HTMLElement;
  private items: { el: HTMLElement; arrow: HTMLElement; phase: number }[] = [];

  constructor(ui: UIRoot, private cfg: ExteriorConfig['threats']) {
    this.layer = ui.layer('threats');
    for (let i = 0; i < cfg.max; i++) {
      const arrow = h('div', { class: 'ind-arrow' });
      const el = h('div', { class: 'ind ind-threat' }, arrow, h('span', { class: 'ind-bang' }, '!'));
      el.style.setProperty('--ind-size', `${cfg.size}px`);
      el.hidden = true;
      this.layer.append(el);
      this.items.push({ el, arrow, phase: 0 });
    }
  }

  update(dt: number, camera: THREE.Camera, threats: readonly Threat[], px: number, pz: number): void {
    const W = window.innerWidth, H = window.innerHeight, c = this.cfg;
    const rect = { left: c.inset, top: c.inset, right: W - c.inset, bottom: H - c.inset };
    camera.updateMatrixWorld();
    let used = 0;
    for (const { e, d } of huntersOf(threats, px, pz)) {
      if (used >= this.items.length) break;
      v.set(e.x, 0.9, e.z).project(camera);
      if (Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1) continue; // on screen: he has his own "!" / "?"
      const m = edgeMarker(((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H, rect);
      if (!m) continue;
      const it = this.items[used++]!;
      it.phase = (it.phase + dt * pulseHz(d, c)) % 1;
      const s = 1 + c.pulseScale * (0.5 - 0.5 * Math.cos(it.phase * Math.PI * 2));
      it.el.hidden = false;
      it.el.style.transform = `translate(${m.x}px, ${m.y}px) scale(${s.toFixed(3)})`;
      it.arrow.style.transform = `rotate(${m.angle}rad)`;
    }
    for (let i = used; i < this.items.length; i++) this.items[i]!.el.hidden = true;
  }

  setHidden(on: boolean): void {
    this.layer.style.display = on ? 'none' : '';
  }

  dispose(): void {
    this.layer.remove();
  }
}
