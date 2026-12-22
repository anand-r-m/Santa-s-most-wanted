/** The home screen DOM: title, menu stack (PLAY / LEVELS / LOADOUT / SETTINGS), footer, ornamental frame and the panels they open. */
import { h } from '../root';
import { buildLogo } from '../logo';
import { mountFrame } from './frame';
import { bindNav, hoverFocus } from './nav';
import { mountDifficultyPicker } from './difficultyPicker';
import { mountLevelsPanel } from './levelsPanel';
import { mountSettingsPanel } from './settingsPanel';
import { mountHowToPlay } from '../menus/howToPlay';
import { mountLoadoutPanel } from '../loadoutPanel';
import { ABILITIES } from '../../scenes/DuelScene';
import { fmt, PROGRESSION } from '../../systems/progressionConfig';
import { nextRegion, REGIONS, regionById, isEnterable } from '../../systems/regions';
import { upgradeById } from '../../systems/upgrades';
import type { GameContext } from '../../scenes/Scene';
import pkg from '../../../package.json';

export interface HomeHooks {
  /** A region was picked (PLAY or a Levels card). The scene runs the take-off, then asks the flow to fly. */
  onPlay(regionId: string): void;
  /** Hover / focus on PLAY: Santa waves. */
  onWave(on: boolean): void;
  /** Progress was reset: the scene rebuilds the menu. */
  onReset(): void;
}

export interface HomeUi {
  /** Take-off started: ignore every input. */
  lock(): void;
  dispose(): void;
}

/** The region PLAY starts: the next unfinished one, else the last one the route has reached (replay). */
export function playTarget(done: ReadonlySet<string>): string {
  const next = nextRegion(done);
  if (next) return next.id;
  const open = REGIONS.filter((r) => isEnterable(r, done));
  return (open[open.length - 1] ?? REGIONS[0]!).id;
}

export function mountHomeUi(ctx: GameContext, hooks: HomeHooks): HomeUi {
  const T = PROGRESSION.text.home;
  const root = ctx.ui.layer('home-ui');
  mountFrame(root);
  const P = ctx.progress;
  const target = regionById(playTarget(P.completed))!;
  const replay = P.completed.has(target.id);

  const play = h('button', { class: 'home-play', type: 'button' },
    h('span', { class: 'play-label' }, T.play), h('span', { class: 'play-sub' }, fmt(replay ? T.replay : T.next, { name: target.name })));
  const btn = (label: string, icon: string): HTMLButtonElement => h('button', { class: 'home-btn', type: 'button' }, h('span', { class: 'hb-icon' }, icon), h('span', {}, label));
  const levels = btn(T.levels, '🗺️'), loadout = btn(T.loadout, '⚔️'), howto = btn(T.howto, '❓'), settings = btn(T.settings, '⚙️');
  const menu = h('div', { class: 'home-menu' }, play, levels, loadout, howto, settings);
  for (const b of [play, levels, loadout, howto, settings]) hoverFocus(b);

  const titleEl = buildLogo(T.title1, T.title2, T.subtitle);

  const icons = h('span', { class: 'home-icons' });
  const own = P.upgrades.map((id) => upgradeById(id)).filter((u): u is NonNullable<typeof u> => !!u);
  own.slice(0, 10).forEach((u) => icons.append(h('span', { class: 'own-icon', title: `${u.name}: ${u.desc}`, 'data-rarity': u.rarity }, u.icon)));
  if (own.length > 10) icons.append(h('span', { class: 'own-more' }, `+${own.length - 10}`));
  const foot = h('div', { class: 'home-foot' },
    h('span', { class: 'foot-held' }, fmt(T.held, { n: own.length })), icons,
    h('span', { class: 'foot-spacer' }), h('span', { class: 'foot-keys' }, T.keys), h('span', { class: 'foot-ver' }, fmt(T.version, { v: pkg.version })));
  const column = h('div', { class: 'home-column' }, titleEl, menu);
  root.append(column, foot);

  let panel: { dispose(): void; back?(): boolean } | null = null;
  let locked = false;
  const closePanel = () => {
    panel?.dispose();
    panel = null;
    menu.classList.remove('dim');
    (document.activeElement as HTMLElement | null)?.blur?.();
    play.focus({ preventScroll: true });
  };
  const open = (make: () => { dispose(): void; back?(): boolean }) => {
    if (panel || locked) return;
    menu.classList.add('dim');
    panel = make();
  };
  const start = (id: string) => {
    if (locked) return;
    locked = true;
    panel?.dispose();
    panel = null;
    root.classList.add('locked');
    hooks.onPlay(id);
  };

  // A new game asks for the difficulty first.
  play.addEventListener('click', () => {
    if (!P.needsIntro) return start(target.id);
    open(() => mountDifficultyPicker(root, ctx.settings().difficulty, (difficulty) => {
      ctx.bus.emit('settings:changed', { difficulty });
      start(target.id);
    }, closePanel));
  });
  levels.addEventListener('click', () => open(() => ({ dispose: mountLevelsPanel(root, P, start, closePanel) })));
  loadout.addEventListener('click', () => open(() => ({
    dispose: mountLoadoutPanel(root, {
      abilities: ABILITIES, text: PROGRESSION.text.loadout, regions: REGIONS, unlocked: () => P.abilities, loadout: () => P.loadout,
      onChange: (next) => { P.setLoadout(next); P.persist(); }, onClose: closePanel,
    }),
  })));
  howto.addEventListener('click', () => open(() => mountHowToPlay(root, ctx, closePanel)));
  const flow = (type: 'replayIntro' | 'viewCredits') => ctx.bus.emit('flow:event', { type });
  settings.addEventListener('click', () => open(() => mountSettingsPanel(root, ctx, {
    onClose: closePanel,
    onReset: () => { P.reset(); panel = null; hooks.onReset(); },
    onReplayIntro: () => flow('replayIntro'),
    onCredits: () => flow('viewCredits'),
  })));
  // Wave on hover / keyboard focus only (not the initial auto-focus, or Santa would nod at the camera forever).
  let armed = false;
  for (const on of ['pointerenter', 'focus'] as const) play.addEventListener(on, () => armed && hooks.onWave(true));
  for (const off of ['pointerleave', 'blur'] as const) play.addEventListener(off, () => armed && hooks.onWave(document.activeElement === play && off === 'pointerleave'));

  const offMenuNav = bindNav(() => (panel ? null : menu));
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Escape' || e.repeat) return;
    e.preventDefault();
    ctx.input.consume();
    if (locked) return;
    if (panel?.back?.()) return;
    if (panel) closePanel();
  };
  window.addEventListener('keydown', onKey);
  play.focus({ preventScroll: true });
  armed = true;

  return {
    lock: () => { locked = true; },
    dispose: () => {
      offMenuNav();
      window.removeEventListener('keydown', onKey);
      panel?.dispose();
      root.remove();
    },
  };
}
