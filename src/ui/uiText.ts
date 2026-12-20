import { V, type Json } from '../data/validate';

export interface UiText {
  rotate: { title: string; body: string };
  paused: { title: string; body: string; resume: string };
  hints: { keys: string[]; label: string }[];
  touch: { attack: string; dash: string; interact: string; pause: string };
}

export function parseUiText(raw: Json, file = 'ui.json'): UiText {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const r = v.obj(o.rotate, 'rotate');
  const p = v.obj(o.paused, 'paused');
  const t = v.obj(o.touch, 'touch');
  return {
    rotate: { title: v.str(r.title, 'rotate.title'), body: v.str(r.body, 'rotate.body') },
    paused: { title: v.str(p.title, 'paused.title'), body: v.str(p.body, 'paused.body'), resume: v.str(p.resume, 'paused.resume') },
    hints: v.arr(o.hints, 'hints').map((h, i) => {
      const ho = v.obj(h, `hints[${i}]`);
      return {
        keys: v.arr(ho.keys, `hints[${i}].keys`).map((k, j) => v.str(k, `hints[${i}].keys[${j}]`)),
        label: v.str(ho.label, `hints[${i}].label`),
      };
    }),
    touch: {
      attack: v.str(t.attack, 'touch.attack'),
      dash: v.str(t.dash, 'touch.dash'),
      interact: v.str(t.interact, 'touch.interact'),
      pause: v.str(t.pause, 'touch.pause'),
    },
  };
}
