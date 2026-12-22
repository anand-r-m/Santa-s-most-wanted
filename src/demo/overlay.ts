/** The explainer layer over the game: chapter cards, captions, ring + arrow callouts, tap marks, the end card. Never takes input. */
import * as THREE from 'three';
import { h } from '../ui/root';
import { buildLogo } from '../ui/logo';

export type Point = { x: number; y: number; z: number };
/** Where a callout points, in screen pixels. Null = not on screen right now. */
export type Aim = () => { x: number; y: number; w: number; h: number } | null;

const v = new THREE.Vector3();

export function domAim(selector: string): Aim {
  return () => {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      const r = el.getBoundingClientRect();
      const on = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      if (on && r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0) return { x: r.x, y: r.y, w: r.width, h: r.height };
    }
    return null;
  };
}

export function worldAim(at: () => Point | null, camera: () => THREE.Camera | null, size = 120): Aim {
  return () => {
    const p = at(), c = camera();
    if (!p || !c) return null;
    v.set(p.x, p.y, p.z).project(c);
    return { x: ((v.x + 1) / 2) * innerWidth - size / 2, y: ((1 - v.y) / 2) * innerHeight - size / 2, w: size, h: size };
  };
}

export class Overlay {
  readonly root = h('div', { class: 'demo-ui' });
  /** The input display goes here, below everything else. */
  readonly under = h('div');
  private card = h('div', { class: 'demo-card' });
  private cap = h('div', { class: 'demo-caption' });
  private ring = h('div', { class: 'demo-ring' });
  private tag = h('div', { class: 'demo-tag' });
  private aim: Aim | null = null;
  private above = false;

  constructor() {
    this.root.append(this.under, this.ring, this.tag, this.cap, this.card);
    document.body.append(this.root);
    // A mark where the script clicks a button.
    window.addEventListener('click', (e) => {
      const t = e.target as Element | null;
      if (!t || t === document.body) return;
      const r = t.getBoundingClientRect();
      const m = h('i', { class: 'demo-tap', style: `left:${r.x + r.width / 2}px;top:${r.y + r.height / 2}px` });
      this.root.append(m);
      setTimeout(() => m.remove(), 600);
    }, true);
  }

  /** Cover everything with plain night blue (loads happen behind it). */
  cover(): void {
    this.card.replaceChildren();
    this.card.className = 'demo-card on';
  }

  chapter(title: string, sub: string): void {
    this.card.replaceChildren(h('div', { class: 'demo-card-in' }, h('div', { class: 'demo-card-title' }, title), h('i', { class: 'demo-card-bar' }), h('div', { class: 'demo-card-sub' }, sub)));
    this.card.className = 'demo-card on';
  }

  logo(title1: string, title2: string, sub: string): void {
    this.card.replaceChildren(h('div', { class: 'demo-logo slam' }, buildLogo(title1, title2, sub)));
    this.card.className = 'demo-card on';
  }

  endCard(title1: string, title2: string, end: { cta: string; url: string; credit: string }): void {
    this.card.replaceChildren(h('div', { class: 'demo-end' }, h('div', { class: 'demo-logo' }, buildLogo(title1, title2)),
      h('div', { class: 'demo-end-cta' }, end.cta), h('div', { class: 'demo-end-url' }, end.url), h('div', { class: 'demo-end-credit' }, end.credit)));
    this.card.className = 'demo-card on';
  }

  uncover(fade = true): void {
    this.card.className = fade ? 'demo-card fade' : 'demo-card';
  }

  caption(text: string | null): void {
    this.cap.classList.toggle('on', !!text);
    if (!text) return;
    this.cap.replaceChildren(h('span', {}, text));
  }

  callout(aim: Aim | null, label = '', above = false): void {
    this.aim = aim;
    this.above = above;
    this.tag.textContent = label;
    this.update();
  }

  /** Every frame: the ring and its label follow their target. */
  update(): void {
    // A dialogue box fills the bottom: the caption moves to the top and the input display makes room.
    this.root.classList.toggle('talk', !!document.querySelector('.dialogue-layer.on'));
    this.root.classList.toggle('duel', !!document.querySelector('#ui.in-duel .ability-bar'));
    this.root.classList.toggle('paper', !!document.querySelector('.arrest-screen'));
    const r = this.aim?.() ?? null;
    this.ring.classList.toggle('on', !!r);
    this.tag.classList.toggle('on', !!r);
    if (!r) return;
    const pad = 12, W = innerWidth, H = innerHeight;
    this.ring.style.cssText = `left:${r.x - pad}px;top:${r.y - pad}px;width:${r.w + pad * 2}px;height:${r.h + pad * 2}px`;
    // The label goes under targets in the top half and over the others, and stays inside the screen.
    const under = !this.above && r.y + r.h / 2 < H / 2, tw = this.tag.offsetWidth, th = this.tag.offsetHeight;
    const cx = r.x + r.w / 2, left = Math.min(W - tw - 28, Math.max(28, cx - tw / 2));
    this.tag.classList.toggle('under', under);
    this.tag.style.left = `${left}px`;
    this.tag.style.top = `${under ? r.y + r.h + pad + 34 : r.y - pad - 34 - th}px`;
    this.tag.style.setProperty('--ax', `${Math.min(tw - 24, Math.max(24, cx - left))}px`);
  }
}
