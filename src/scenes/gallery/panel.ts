import type { GameContext } from '../Scene';
import { h } from '../../ui/root';

export interface PanelOpts {
  total: number;
  vfx: number;
  fallbacks: string[];
  warnings: string[];
  /** role ids in display order (prev / next / name chips snap the camera to them) */
  roles: string[];
  onRole(i: number): void;
  /** build + load the props sections (not loaded by default: it is the slow part) */
  onExpand(): Promise<{ baseCount: number }>;
  onBase(on: boolean): void;
  onLabels(on: boolean): void;
  /** true = the real gameplay camera, false = free orbit camera (default) */
  onCamera(game: boolean): void;
  onFog(on: boolean): void;
}

/** Kraft side panel for the gallery: counts, toggles, audio players, fallback list. */
export class GalleryPanel {
  private el: HTMLDivElement;
  private chips: HTMLButtonElement[] = [];
  private cur = 0;

  constructor(ctx: GameContext, o: PanelOpts) {
    this.el = ctx.ui.layer('gallery-panel-layer');
    const panel = h('div', { class: 'gallery-panel interactive' });
    panel.append(
      h('div', { class: 'gp-title' }, 'Asset gallery'),
      h('div', { class: 'gp-line' }, `${o.total} models · ${o.vfx} vfx · ${Object.keys(ctx.assets.data.audio).length} sounds`),
      h('div', { class: 'gp-line gp-help' }, 'Game cam: WASD / arrows pan · Orbit cam: drag = rotate, right-drag = pan, wheel = zoom'),
    );
    const toggles = h('div', { class: 'gp-row' });
    const toggle = (label: string, init: boolean, fn: (on: boolean) => void) => {
      let on = init;
      const b = h('button', { class: 'btn btn-kraft gp-btn' }, `${label}: ${on ? 'on' : 'off'}`);
      b.addEventListener('click', () => {
        on = !on;
        b.textContent = `${label}: ${on ? 'on' : 'off'}`;
        fn(on);
      });
      toggles.append(b);
    };
    toggle('Game cam', false, o.onCamera);
    toggle('Labels', true, o.onLabels);
    toggle('Fog', true, o.onFog);
    panel.append(toggles);

    const go = (i: number) => {
      this.cur = (i + o.roles.length) % o.roles.length;
      this.chips.forEach((c, k) => c.classList.toggle('gp-on', k === this.cur));
      o.onRole(this.cur);
    };
    const nav = h('div', { class: 'gp-row' });
    const prev = h('button', { class: 'btn btn-kraft gp-btn' }, '◀ Prev');
    const next = h('button', { class: 'btn btn-kraft gp-btn' }, 'Next ▶');
    prev.addEventListener('click', () => go(this.cur - 1));
    next.addEventListener('click', () => go(this.cur + 1));
    nav.append(prev, next);
    const names = h('div', { class: 'gp-audio' });
    o.roles.forEach((r, i) => {
      const c = h('button', { class: 'gp-chip' }, r);
      c.addEventListener('click', () => go(i));
      this.chips.push(c);
      names.append(c);
    });
    this.chips[0]?.classList.add('gp-on');
    panel.append(h('div', { class: 'gp-sub' }, 'Roles'), nav, names);

    const expand = h('button', { class: 'btn btn-kraft gp-btn' }, 'Load props & other sections');
    expand.addEventListener('click', () => {
      expand.disabled = true;
      expand.textContent = 'Loading…';
      void o.onExpand().then(({ baseCount }) => {
        expand.textContent = 'Props loaded';
        if (baseCount) toggle(`Base models (${baseCount})`, false, o.onBase);
      });
    });
    panel.append(h('div', { class: 'gp-sub' }, 'Props (below the roles row)'), expand);

    if (o.fallbacks.length) {
      panel.append(h('div', { class: 'gp-sub' }, `Placeholders (${o.fallbacks.length})`), h('div', { class: 'gp-list gp-warn' }, o.fallbacks.join(', ')));
    }
    if (o.warnings.length) {
      panel.append(h('div', { class: 'gp-sub' }, `Warnings (${o.warnings.length})`), h('div', { class: 'gp-list gp-warn' }, o.warnings.slice(0, 12).join('\n')));
    }
    const audioIds = Object.keys(ctx.assets.data.audio);
    if (audioIds.length) {
      const list = h('div', { class: 'gp-audio' });
      for (const id of audioIds) {
        const b = h('button', { class: 'gp-chip' }, id);
        b.addEventListener('click', () => {
          if (ctx.assets.data.audio[id]!.loop) ctx.audio.playMusic(id);
          else ctx.audio.play(id);
        });
        list.append(b);
      }
      const stop = h('button', { class: 'gp-chip gp-stop' }, '■ stop music');
      stop.addEventListener('click', () => ctx.audio.stopMusic());
      list.append(stop);
      panel.append(h('div', { class: 'gp-sub' }, 'Audio'), list);
    }
    this.el.append(panel);
  }

  dispose(): void {
    this.el.remove();
  }
}
