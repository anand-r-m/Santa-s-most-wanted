/**
 * DOM marks over enemies' heads ("?" suspicious/searching, "!" chasing, "📱 LIVE" filming), projected from
 * world space each frame, plus the "SPOTTED!" toast and the "BUSTED!" beat. UI stays in the DOM, never WebGL.
 */
import * as THREE from 'three';
import { h, type UIRoot } from './root';

export type MarkKind = 'none' | 'sus' | 'hmm' | 'alert' | 'live';

export interface MarkTexts {
  suspicious: string;
  hmm: string;
  alert: string;
  live: string;
}

const _v = new THREE.Vector3();

export class EnemyMarks {
  private layer: HTMLDivElement;
  private els = new Map<string, { el: HTMLDivElement; kind: MarkKind }>();

  constructor(ui: UIRoot, private text: MarkTexts) {
    this.layer = ui.layer('enemy-marks');
  }

  /** Position + content for one enemy. `opacity` lets "?" fade in with awareness. */
  set(id: string, kind: MarkKind, x: number, y: number, z: number, camera: THREE.Camera, opacity = 1): void {
    let m = this.els.get(id);
    if (!m) {
      m = { el: h('div', { class: 'enemy-mark' }), kind: 'none' };
      this.layer.append(m.el);
      this.els.set(id, m);
    }
    if (m.kind !== kind) {
      m.kind = kind;
      // "Hmm…" is styled like the "?" it replaces.
      m.el.className = `enemy-mark ${kind === 'none' ? '' : `on ${kind === 'hmm' ? 'sus' : kind}`}`;
      m.el.textContent = kind === 'sus' ? this.text.suspicious : kind === 'hmm' ? this.text.hmm : kind === 'alert' ? this.text.alert : kind === 'live' ? this.text.live : '';
    }
    if (kind === 'none') return;
    _v.set(x, y, z).project(camera);
    const w = this.layer.clientWidth, hh = this.layer.clientHeight;
    const off = _v.z > 1 || Math.abs(_v.x) > 1.2 || Math.abs(_v.y) > 1.2;
    m.el.style.visibility = off ? 'hidden' : 'visible';
    m.el.style.opacity = String(opacity);
    m.el.style.transform = `translate(${((_v.x + 1) / 2) * w}px, ${((1 - _v.y) / 2) * hh}px) translate(-50%, -100%)`;
  }

  setHidden(on: boolean): void {
    this.layer.style.display = on ? 'none' : '';
  }

  dispose(): void {
    this.layer.remove();
    this.els.clear();
  }
}

/** "SPOTTED! · Naughty meter ↑" toast (top centre, 2.2 s). Re-triggering restarts it. */
export function mountSpottedToast(ui: UIRoot, text: string): { show(): void; dispose(): void } {
  const layer = ui.layer('spotted-layer');
  const el = h('div', { class: 'spotted-toast' }, text);
  layer.append(el);
  let timer = 0;
  return {
    show() {
      el.classList.add('on');
      clearTimeout(timer);
      timer = window.setTimeout(() => el.classList.remove('on'), 2200);
    },
    dispose() {
      clearTimeout(timer);
      layer.remove();
    },
  };
}

/** Big "BUSTED!" pop during the freeze before the arrest screen. Returns a remover. */
export function showBusted(ui: UIRoot, text: string): () => void {
  const layer = ui.layer('busted-layer');
  layer.append(h('div', { class: 'busted-text' }, text));
  return () => layer.remove();
}
