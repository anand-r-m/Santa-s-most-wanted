import type { GameContext } from '../Scene';
import { h } from '../../ui/root';

export interface PanelOpts {
  total: number;
  vfx: number;
  fallbacks: string[];
  warnings: string[];
  /** number of raw base models hidden behind the 'Base models' toggle */
  baseCount: number;
  onBase(on: boolean): void;
  onLabels(on: boolean): void;
  /** true = free orbit camera, false = the real gameplay camera */
  onCamera(orbit: boolean): void;
  onFog(on: boolean): void;
}

/** Kraft side panel for the gallery: counts, toggles, audio players, fallback list. */
export class GalleryPanel {
  private el: HTMLDivElement;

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
    toggle('Orbit cam', false, o.onCamera);
    toggle('Labels', true, o.onLabels);
    toggle('Fog', true, o.onFog);
    if (o.baseCount) toggle(`Base models (${o.baseCount})`, false, o.onBase);
    panel.append(toggles);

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
