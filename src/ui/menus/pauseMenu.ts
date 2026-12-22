/**
 * The pause menu (Esc / the pause button), board 25: a kraft panel over a navy scrim with Resume, Restart region (confirm),
 * Settings, How to play and Quit to home (confirm). The game itself is frozen by `Pause` (SceneManager skips every update,
 * so the dawn timer stops too); this is only the DOM. Mounted once, outside #ui, shown while the "menu" pause reason is on.
 */
import { h } from '../root';
import { bindNav, hoverFocus } from '../home/nav';
import { mountSettingsPanel } from '../home/settingsPanel';
import { showConfirm, type ConfirmHandle } from './confirm';
import { mountHowToPlay } from './howToPlay';
import { MENUS } from '../../systems/menusConfig';
import type { FlowEvent } from '../../core/gameFlow';
import type { GameContext } from '../../scenes/Scene';

interface Sub { dispose(): void; back?(): boolean }

export function mountPauseMenu(ctx: GameContext): () => void {
  const P = MENUS.pause;
  const root = h('div', { class: 'pause-ui' });
  root.hidden = true;
  document.body.append(root);
  let main: HTMLElement | null = null;
  let sub: Sub | null = null;
  let confirm: ConfirmHandle | null = null;
  let offNav = () => {};

  const flow = (e: FlowEvent) => ctx.bus.emit('flow:event', e);
  const resume = () => ctx.pause.set('menu', false);
  /** Leave the paused night: unpause first so the next scene starts running. */
  const leave = (fn: () => void) => () => {
    resume();
    fn();
  };
  const bindMain = () => {
    offNav();
    offNav = bindNav(() => main);
  };
  const closeSub = () => {
    sub?.dispose();
    sub = null;
    main?.classList.remove('dim');
    bindMain();
    main?.querySelector<HTMLElement>('.pause-settings')?.focus({ preventScroll: true });
  };
  const openSub = (make: () => Sub) => {
    if (sub || confirm) return;
    offNav();
    main?.classList.add('dim');
    sub = make();
  };
  const ask = (text: typeof P.restartConfirm, yes: () => void) => {
    if (sub || confirm) return;
    offNav();
    main?.classList.add('dim');
    confirm = showConfirm(root, text, () => { confirm = null; yes(); }, () => {
      confirm = null;
      main?.classList.remove('dim');
      bindMain();
    });
  };

  const build = () => {
    const button = (cls: string, label: string, fn: () => void, extra = ''): HTMLButtonElement => {
      const b = h('button', { class: `btn ${cls} pause-btn ${extra}`.trim(), type: 'button' }, label);
      hoverFocus(b);
      b.addEventListener('click', fn);
      return b;
    };
    const resumeBtn = button('btn-primary', P.resume, resume);
    main = h('div', { class: 'kraft-panel pause-panel' },
      h('div', { class: 'kraft-banner' }, P.title),
      resumeBtn,
      button('btn-kraft', P.restart, () => ask(P.restartConfirm, leave(() => flow({ type: 'retry' })))),
      button('btn-kraft', P.settings, () => openSub(() => mountSettingsPanel(root, ctx, {
        onClose: closeSub,
        onReset: leave(() => { ctx.progress.reset(); flow({ type: 'toHome' }); }),
        onReplayIntro: leave(() => flow({ type: 'replayIntro' })),
        confirmReplay: true,
      })), 'pause-settings'),
      button('btn-kraft', P.howto, () => openSub(() => mountHowToPlay(root, ctx, closeSub))),
      button('btn-kraft', P.quit, () => ask(P.quitConfirm, leave(() => flow({ type: 'toHome' })))),
      h('div', { class: 'pause-note' }, P.note));
    root.replaceChildren(main);
    bindMain();
    resumeBtn.focus({ preventScroll: true });
  };
  const teardown = () => {
    offNav();
    confirm?.dispose();
    sub?.dispose();
    confirm = sub = main = null;
    root.replaceChildren();
  };

  const sync = () => {
    const open = ctx.pause.has('menu');
    if (open === !root.hidden) return;
    root.hidden = !open;
    if (open) build();
    else teardown();
  };
  // Esc steps back one level (confirm → sub-panel → resume). Registered after the input listener; consuming the press keeps the game loop from re-opening the menu.
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Escape' || e.repeat || root.hidden) return;
    e.preventDefault();
    ctx.input.consume();
    if (confirm) confirm.cancel();
    else if (sub) {
      if (!sub.back?.()) closeSub();
    } else resume();
  };
  window.addEventListener('keydown', onKey);
  const offPause = ctx.pause.onReasons(sync);
  return () => {
    offPause();
    window.removeEventListener('keydown', onKey);
    teardown();
    root.remove();
  };
}
