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

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EventBus } from './core/events';
import { Input, attachKeyboard } from './core/input/input';
import { Loop } from './core/loop';
import { InputMode } from './core/input/mode';
import { Pause } from './core/pause';
import { parsePlayer } from './entities/playerConfig';
import { parseUiText } from './ui/uiText';
import { mountSystemOverlays } from './ui/systemOverlays';
import { mountFullscreen } from './ui/fullscreen';
import { applySettingsPatch, isMobile, parseSettings, type GameConfig } from './core/settings';
import { loadSave, writeSave } from './core/save';
import { parseAssets } from './core/assets/parse';
import { AssetRegistry } from './core/assets/registry';
import { AudioManager } from './core/audio';
import { View } from './render/renderer';
import { Post } from './render/post';
import { FACTORIES } from './render/procedural';
import { setGlowCap } from './render/procedural/kit';
import { DebugOverlay } from './debug/overlay';
import { UIRoot } from './ui/root';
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

const BASE = import.meta.env.BASE_URL; // "/Santa-s-most-wanted/"

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const config: GameConfig = { ...parseSettings(settingsJson), player: parsePlayer(playerJson), text: parseUiText(uiJson) };
  const assetsData = parseAssets(assetsJson);
  const save = loadSave(config.defaults);
  let settings = save.settings;

  const bus = new EventBus();
  const input = new Input();
  attachKeyboard(input);
  const view = new View(document.getElementById('game')!, config.render);
  const mobile = isMobile();
  const pause = new Pause();
  const inputMode = new InputMode(mobile ? 'touch' : 'keyboard');
  inputMode.attach();
  mountSystemOverlays(pause, inputMode, input, config.text);
  const fullscreen = mountFullscreen(pause, input, config.text);
  view.renderer.shadowMap.enabled = !mobile;
  view.renderer.shadowMap.type = THREE.PCFShadowMap;
  const r = config.render;
  setGlowCap(r.glowMax);
  const post = new Post(view, r.bloom);
  const ui = new UIRoot(document.getElementById('ui')!);
  const debug = params.has('debug') ? new DebugOverlay(document.body) : null;
  const loader = new GLTFLoader();
  const assets = new AssetRegistry(assetsData, FACTORIES, (url) => loader.loadAsync(url), `${BASE}assets/`);
  assets.characterScale = config.world.characterScale;
  const audio = new AudioManager(assetsData.audio, `${BASE}assets/`, bus);
  audio.applySettings(settings);

  const ctx: GameContext = {
    bus, input, view, post, config, save, ui, debug, assets, audio, params,
    mobile, pause, inputMode,
    settings: () => settings,
  };

  // Settings changes are persisted and broadcast by the bus itself.
  bus.on('settings:changed', (patch) => {
    settings = applySettingsPatch(settings, patch);
    save.settings = settings;
    writeSave(save);
    audio.applySettings(settings);
  });


  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.textContent = 'Loading the sleigh…';
  document.body.appendChild(loading);

  const scenes = new SceneManager(ctx);
  scenes.register('exterior', () => new ExteriorScene());
  scenes.register('interior', () => new InteriorScene());
  scenes.register('duel', () => new DuelScene());
  scenes.register('gallery', () => new GalleryScene());
  await scenes.go(params.has('gallery') ? 'gallery' : 'exterior');
  loading.remove();

  const loop = new Loop((dt, elapsed) => {
    if (input.pressed('fullscreen')) fullscreen.toggle();
    if (input.pressed('pause') && !pause.has('orientation')) pause.toggle('menu');
    scenes.frame(dt, elapsed);
    debug?.frame(dt);
    input.endFrame();
  });
  loop.start();
}

boot().catch((e: unknown) => {
  console.error(e);
  const el = document.createElement('div');
  el.className = 'fatal';
  el.textContent = `Santa tripped on the chimney.\n\n${e instanceof Error ? e.message : String(e)}`;
  document.body.appendChild(el);
});
