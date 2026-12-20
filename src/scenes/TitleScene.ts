import { DomScene } from './flow/DomScene';
import { h } from '../ui/root';
import { PROGRESSION } from '../systems/progressionConfig';

/** Placeholder title (the real one is M13): name, Start / Continue, New game (asks twice). */
export class TitleScene extends DomScene {
  readonly id = 'title' as const;
  protected readonly cls = 'screen-title';

  protected build(): void {
    const T = PROGRESSION.text.title;
    const p = this.ctx.progress;
    const started = p.completed.size > 0 || p.upgrades.length > 0;
    const start = h('button', { class: 'btn btn-primary', type: 'button' }, started ? T.continue : T.start);
    const go = () => this.flow({ type: 'start' });
    start.addEventListener('click', go);
    const kids: HTMLElement[] = [h('div', { class: 'title-name' }, T.name), h('div', { class: 'title-tag' }, T.tag), start];
    if (started) {
      const fresh = h('button', { class: 'btn btn-kraft title-new', type: 'button' }, T.newGame);
      let armed = false;
      fresh.addEventListener('click', () => {
        if (!armed) {
          armed = true;
          fresh.textContent = `${T.newGame}? ✓`;
          return;
        }
        p.reset();
        go();
      });
      kids.push(fresh);
    }
    this.root.append(h('div', { class: 'title-box' }, ...kids));
    this.keys({ Enter: go, Space: go });
  }
}
