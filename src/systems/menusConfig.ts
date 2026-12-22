/** data/menus.json: pause menu, extra settings rows, controls reference and the How to play card. Pure parse. */
import { V, type Json } from '../data/validate';
import menusJson from '../data/menus.json';

export interface ConfirmText { title: string; body: string; yes: string; no: string }
export interface KeyRow { keys: string[]; label: string }
export interface TouchRow { icon: string; label: string }
export interface HowToPanel { icon: string; title: string; lines: { text: string; touch: string }[] }

export interface MenusConfig {
  pause: { title: string; resume: string; restart: string; settings: string; howto: string; quit: string; note: string; restartConfirm: ConfirmText; quitConfirm: ConfirmText; introConfirm: ConfirmText };
  settings: { hints: string; hintsHint: string; replayIntro: string; replayIntroButton: string; controls: string; controlsButton: string; credits: string; creditsButton: string; iosTitle: string; iosSteps: string[]; soundNote: string };
  controls: { title: string; keyboardTitle: string; touchTitle: string; close: string; keyboard: KeyRow[]; touch: TouchRow[] };
  howto: { title: string; close: string; controlsTitle: string; soundNote: string; panels: HowToPanel[] };
}

export function parseMenus(raw: Json, file = 'menus.json'): MenusConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const strs = <K extends string>(x: Json, p: string, keys: readonly K[]): Record<K, string> => {
    const d = v.obj(x, p);
    return Object.fromEntries(keys.map((k) => [k, v.str(d[k], `${p}.${k}`)])) as Record<K, string>;
  };
  const confirm = (x: Json, p: string): ConfirmText => strs(x, p, ['title', 'body', 'yes', 'no'] as const);
  const pause = v.obj(o.pause, 'pause');
  const set = v.obj(o.settings, 'settings');
  const ctl = v.obj(o.controls, 'controls');
  const how = v.obj(o.howto, 'howto');
  const panels = v.arr(how.panels, 'howto.panels').map((x, i): HowToPanel => {
    const p = `howto.panels[${i}]`;
    const d = v.obj(x, p);
    const lines = v.arr(d.lines, `${p}.lines`).map((l, j) => {
      const ld = v.obj(l, `${p}.lines[${j}]`);
      const text = v.str(ld.text, `${p}.lines[${j}].text`);
      return { text, touch: v.optStr(ld.touch, `${p}.lines[${j}].touch`) ?? text };
    });
    if (lines.length === 0) v.fail(`${p}.lines`, 'needs at least one line');
    return { icon: v.str(d.icon, `${p}.icon`), title: v.str(d.title, `${p}.title`), lines };
  });
  if (panels.length !== 3) v.fail('howto.panels', 'the card has exactly 3 panels');
  return {
    pause: {
      ...strs(pause, 'pause', ['title', 'resume', 'restart', 'settings', 'howto', 'quit', 'note'] as const),
      restartConfirm: confirm(pause.restartConfirm, 'pause.restartConfirm'),
      quitConfirm: confirm(pause.quitConfirm, 'pause.quitConfirm'),
      introConfirm: confirm(pause.introConfirm, 'pause.introConfirm'),
    },
    settings: {
      ...strs(set, 'settings', ['hints', 'hintsHint', 'replayIntro', 'replayIntroButton', 'controls', 'controlsButton', 'credits', 'creditsButton', 'iosTitle'] as const),
      soundNote: v.str(set.soundNote, 'settings.soundNote'),
      iosSteps: v.arr(set.iosSteps, 'settings.iosSteps').map((s, i) => v.str(s, `settings.iosSteps[${i}]`)),
    },
    controls: {
      ...strs(ctl, 'controls', ['title', 'keyboardTitle', 'touchTitle', 'close'] as const),
      keyboard: v.arr(ctl.keyboard, 'controls.keyboard').map((r, i) => {
        const d = v.obj(r, `controls.keyboard[${i}]`);
        return { keys: v.arr(d.keys, `controls.keyboard[${i}].keys`).map((k, j) => v.str(k, `controls.keyboard[${i}].keys[${j}]`)), label: v.str(d.label, `controls.keyboard[${i}].label`) };
      }),
      touch: v.arr(ctl.touch, 'controls.touch').map((r, i) => {
        const d = v.obj(r, `controls.touch[${i}]`);
        return { icon: v.str(d.icon, `controls.touch[${i}].icon`), label: v.str(d.label, `controls.touch[${i}].label`) };
      }),
    },
    howto: { ...strs(how, 'howto', ['title', 'close', 'controlsTitle', 'soundNote'] as const), panels },
  };
}

export const MENUS = parseMenus(menusJson);
