import { DomScene } from './flow/DomScene';
import { h } from '../ui/root';
import { PROGRESSION } from '../systems/progressionConfig';

/** Placeholder ending (the real one is M13). */
export class EndingScene extends DomScene {
  readonly id = 'ending' as const;
  protected readonly cls = 'screen-title';

  protected build(): void {
    const T = PROGRESSION.text.ending;
    const back = h('button', { class: 'btn btn-primary', type: 'button' }, T.back);
    const go = () => this.flow({ type: 'endingDone' });
    back.addEventListener('click', go);
    this.root.append(h('div', { class: 'title-box' }, h('div', { class: 'title-name' }, T.title), h('div', { class: 'title-tag' }, T.body), back));
    this.keys({ Enter: go, Space: go });
  }
}
