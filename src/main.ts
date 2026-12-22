import '@fontsource/lilita-one/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/gochi-hand/400.css';
import './ui/styles/tokens.css';
import './ui/styles/base.css';
import './ui/styles/gallery.css';
import './ui/styles/controls.css';
import './ui/styles/hud.css';
import './ui/styles/arrest.css';
import './ui/styles/interior.css';
import './ui/styles/combat.css';
import './ui/styles/talk.css';
import './ui/styles/flow.css';
import './ui/styles/home.css';
import './ui/styles/menus.css';
import './ui/styles/cinematic.css';
import './ui/styles/credits.css';
import './ui/styles/juice.css';
import './ui/styles/crash.css';

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EventBus } from './core/events';
import { Input, attachKeyboard } from './core/input/input';
import { attachMouse } from './core/input/mouse';
import { Loop } from './core/loop';
import { InputMode } from './core/input/mode';
import { Pause } from './core/pause';
import { freezesUi, silences, togglePauseMenu } from './core/pauseRules';
import { bindPausableTimers } from './core/pausableTimer';
import { mountPauseMenu } from './ui/menus/pauseMenu';
import { parsePlayer } from './entities/playerConfig';
import { parseUiText } from './ui/uiText';
import { mountSystemOverlays } from './ui/systemOverlays';
import { mountFullscreen } from './ui/fullscreen';
import { applySettingsPatch, isMobile, parseSettings, type GameConfig } from './core/settings';
import { loadSave, writeSave } from './core/save';
import { Progress } from './core/progress';
import { GameFlow } from './core/gameFlow';
import { PROGRESSION } from './systems/progressionConfig';
import { REGIONS } from './systems/regions';
import { UPGRADES } from './systems/upgrades';
import { ABILITY_IDS } from './systems/combat/combatConfig';
import { HomeScene } from './scenes/HomeScene';
import { SummaryScene } from './scenes/SummaryScene';
import { DraftScene } from './scenes/DraftScene';
import { EndingScene } from './scenes/EndingScene';
import { IntroScene } from './scenes/IntroScene';
import { CreditsScene } from './scenes/CreditsScene';
import { mountFlowDebug } from './debug/flowDebug';
import { parseAssets } from './core/assets/parse';
import { AssetRegistry } from './core/assets/registry';
import { AudioManager, SPRITE_IDS } from './core/audio';
import { parseAudio } from './core/audio/config';
import audioJson from './data/audio.json';
import { View } from './render/renderer';
import { Post } from './render/post';
import { AdaptiveDpr } from './render/adaptiveDpr';
import { FACTORIES } from './render/procedural';
import { setGlowCap } from './render/procedural/kit';
import { DebugOverlay } from './debug/overlay';
import { UIRoot } from './ui/root';
import { LoadingScreen } from './ui/loadingScreen';
import { SceneManager } from './scenes/SceneManager';
import { ExteriorScene } from './scenes/ExteriorScene';
import { InteriorScene } from './scenes/InteriorScene';
import { DuelScene } from './scenes/DuelScene';
import { GalleryScene } from './scenes/GalleryScene';
import type { GameContext } from './scenes/Scene';
import settingsJson from './data/settings.json';
import assetsJson from './data/assets.json';
import playerJson from './data/player.json';
import uiJson from './data/ui.json';
import tutorialJson from './data/tutorial.json';
import { Tutorial, parseTutorial } from './systems/tutorial';
import { linkTutorial } from './systems/tutorialLink';
import { mountHintChip } from './ui/hintChip';
import { mountUiSounds } from './ui/audioHooks';
import { installCrashGuard, type CrashDeps } from './core/crash/install';
import { setReduceMotion } from './render/cameraRig';
import { demoMode, demoSave } from './demo/flags';

/** Set in vite.config.ts. */
declare const __MODELS_HASH__: string;
const BASE = import.meta.env.BASE_URL; // "/Santa-s-most-wanted/"

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const home = PROGRESSION.text.home;
  const loading = new LoadingScreen(home.title1, home.title2, home.loading);
  const config: GameConfig = { ...parseSettings(settingsJson), player: parsePlayer(playerJson), text: parseUiText(uiJson) };
  const assetsData = parseAssets(assetsJson);
  // ?demo: the video mode plays on a throw-away save and never touches the player's own.
  const demo = demoMode(params);
  const store = demo === 'off' ? writeSave : () => undefined;
  const save = demo === 'off' ? loadSave(config.defaults, undefined, PROGRESSION.starterAbilities) : demoSave(config.defaults, PROGRESSION.starterAbilities);
  const progress = new Progress(save, {
    regions: REGIONS, upgrades: UPGRADES, starters: PROGRESSION.starterAbilities, allAbilities: [...ABILITY_IDS], write: (d) => store(d),
  });
  let settings = save.settings;

  const bus = new EventBus();
  const input = new Input();
  attachKeyboard(input);
  attachMouse(input);
  const view = new View(document.getElementById('game')!, config.render);
  const mobile = isMobile();
  const pause = new Pause();
  bindPausableTimers(pause);
  const inputMode = new InputMode(mobile ? 'touch' : 'keyboard');
  inputMode.attach();
  mountSystemOverlays(pause, inputMode, input, config.text);
  const fullscreen = mountFullscreen(pause, input, config.text);
  view.renderer.shadowMap.enabled = !mobile;
  view.renderer.shadowMap.type = THREE.PCFShadowMap;
  const r = config.render;
  setGlowCap(r.glowMax);
  const post = new Post(view, r.bloom);
  const crashDeps: CrashDeps = { bus, pause, view, post };
  const crash = installCrashGuard(crashDeps);
  const ui = new UIRoot(document.getElementById('ui')!);
  const debug = params.has('debug') && demo === 'off' ? new DebugOverlay(document.body) : null;
  const loader = new GLTFLoader();
  const assets = new AssetRegistry(assetsData, FACTORIES, loading.track((url: string) => loader.loadAsync(`${url}?v=${__MODELS_HASH__}`)), `${BASE}assets/`);
  assets.characterScale = config.world.characterScale;
  assets.outline = settings.outline && params.get('outline') !== '0'; // ?outline=0 for A/B frame timing
  const audioCfg = parseAudio(audioJson, new Set(Object.keys(assetsData.audio)), SPRITE_IDS);
  const audio = new AudioManager(assetsData.audio, `${BASE}assets/`, bus, audioCfg);
  audio.applySettings(settings);

  const tutorial = new Tutorial(
    parseTutorial(tutorialJson), save.tutorial, () => progress.persist(), () => inputMode.kind === 'touch',
    () => settings.showHints, () => bus.emit('settings:changed', { showHints: false }),
  );
  linkTutorial(bus, tutorial);
  mountHintChip(tutorial);
  const ctx: GameContext = {
    tutorial, bus, input, view, post, config, save, progress, ui, debug, assets, audio, params,
    mobile, pause, inputMode, fullscreen,
    settings: () => settings,
  };

  // Settings changes are persisted and broadcast by the bus itself.
  bus.on('settings:changed', (patch) => {
    const hintsBack = patch.showHints === true && !settings.showHints;
    settings = applySettingsPatch(settings, patch);
    if (hintsBack) tutorial.reenable();
    save.settings = settings;
    progress.refreshMods();
    store(save);
    audio.applySettings(settings);
  });


  mountUiSounds(bus);
  setReduceMotion(() => settings.reduceShake);
  const scenes = new SceneManager(ctx);
  scenes.onError = (code, e) => crash.fail('error', code, e);
  scenes.register('exterior', () => new ExteriorScene());
  scenes.register('interior', () => new InteriorScene());
  scenes.register('duel', () => new DuelScene());
  scenes.register('gallery', () => new GalleryScene());
  scenes.register('home', () => new HomeScene());
  scenes.register('summary', () => new SummaryScene());
  scenes.register('draft', () => new DraftScene());
  scenes.register('ending', () => new EndingScene());
  scenes.register('intro', () => new IntroScene());
  scenes.register('credits', () => new CreditsScene());
  const flow = new GameFlow(bus, progress, REGIONS, PROGRESSION.rating);
  crashDeps.scenes = scenes;
  crashDeps.flow = flow;
  const bot = (import.meta.env.DEV || import.meta.env.MODE === 'bot') && params.has('bot');
  if (debug || bot) (window as unknown as { __crash: unknown }).__crash = { failures: crash.recorder.failures, clear: () => crash.recorder.clear(), log: () => crash.recorder.log() };
  if (bot) (window as unknown as { __game: unknown }).__game = { bus, scenes, ctx, flow, progress };
  // Pause menu + a frozen game: no scene updates, no CSS animations, no sound while paused. Any scene change closes the menu.
  mountPauseMenu(ctx);
  pause.onReasons(() => {
    document.body.classList.toggle('is-paused', freezesUi(pause));
    audio.mute(silences(pause));
    input.frozen = pause.paused;
  });
  bus.on('scene:change', () => pause.set('menu', false));
  if (debug) {
    (window as unknown as { __game: unknown }).__game = { bus, scenes, ctx, flow, progress }; // headless screenshots / frame timing
    mountFlowDebug(debug, flow, progress, scenes);
    debug.info('audio', () => audio.describe());
    const mem = view.renderer.info.memory;
    debug.info('leaks', () => `listeners ${bus.total()} · geo ${mem.geometries} · tex ${mem.textures} · dom ${document.getElementsByTagName('*').length}`);
  }
  const level = params.get('level');
  if (params.has('gallery')) await scenes.go('gallery');
  else if (level) {
    // ?level=<id>: straight into a region (the flow still runs: its summary, draft and map follow).
    const regionId = REGIONS.find((r) => r.level === level || r.id === level)?.id ?? level;
    flow.state = { name: 'region', regionId, attempt: 1 };
    await scenes.go('exterior', { level, regionId, attempt: 1 });
  } else await scenes.go('home');
  await loading.finish();

  const adaptive = new AdaptiveDpr(r.adaptive);
  bus.on('scene:change', () => adaptive.restart());
  let lastFrame = performance.now(), frameNo = 0;
  view.renderer.shadowMap.autoUpdate = false;
  debug?.info('resolution', () => `${view.canvas.width}×${view.canvas.height} (scale ${adaptive.scale})`);
  const loop = new Loop((dt, elapsed) => {
    if (crash.dead) return;
    const now = performance.now();
    if (adaptive.frame((now - lastFrame) / 1000)) {
      post.setCheapBloom(adaptive.level > 0);
      view.setResolutionScale(adaptive.scale);
    }
    lastFrame = now;
    // Shadows hardly move: every 2nd frame is plenty, every 3rd / 4th on a slow device.
    if (frameNo++ % (2 + adaptive.level) === 0) view.renderer.shadowMap.needsUpdate = true;
    if (input.pressed('fullscreen')) fullscreen.toggle();
    if (input.pressed('pause')) togglePauseMenu(scenes.current?.id, pause);
    if (!pause.paused) tutorial.update(dt);
    scenes.frame(dt, elapsed);
    audio.update(dt);
    debug?.frame(dt);
    input.endFrame();
    crash.frame(performance.now());
  }, (e) => crash.fail('error', 'frame', e));
  loop.start();
  if (bot) (await import('./debug/bot')).startBot({ bus, scenes, ctx, flow, progress });
  if (demo !== 'off') await (await import('./demo')).startDemo({ bus, scenes, ctx, flow, progress }, demo);
}

boot().catch((e: unknown) => {
  console.error(e);
  const el = document.createElement('div');
  el.className = 'fatal';
  el.textContent = `Santa tripped on the chimney.\n\n${e instanceof Error ? e.message : String(e)}`;
  document.body.appendChild(el);
});
