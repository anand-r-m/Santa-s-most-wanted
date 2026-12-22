import type * as THREE from 'three';
import type { EventBus, SceneId } from '../core/events';
import type { Input } from '../core/input/input';
import type { GameConfig, Settings } from '../core/settings';
import type { SaveData } from '../core/save';
import type { View } from '../render/renderer';
import type { DebugOverlay } from '../debug/overlay';
import type { UIRoot } from '../ui/root';
import type { AssetRegistry } from '../core/assets/registry';
import type { Post } from '../render/post';
import type { AudioManager } from '../core/audio';
import type { Pause } from '../core/pause';
import type { InputMode } from '../core/input/mode';
import type { Progress } from '../core/progress';
import type { FullscreenControl } from '../ui/fullscreen';

/** Everything a scene may use. Passed in on enter. */
import type { Tutorial } from '../systems/tutorial';

export interface GameContext {
  bus: EventBus;
  input: Input;
  view: View;
  post: Post;
  config: GameConfig;
  save: SaveData;
  /** Upgrades (`progress.mods`), unlocked abilities, loadout, completed regions. Autosaves through `progress.persist()`. */
  progress: Progress;
  settings(): Settings;
  ui: UIRoot;
  debug: DebugOverlay | null;
  assets: AssetRegistry;
  audio: AudioManager;
  params: URLSearchParams;
  mobile: boolean;
  pause: Pause;
  inputMode: InputMode;
  fullscreen: FullscreenControl;
  /** Region-1 tutorial chips. */
  tutorial: Tutorial;
}

export interface Scene {
  readonly id: SceneId;
  /** The Three.js scene + camera to draw. Null for pure-DOM screens. */
  readonly three: THREE.Scene | null;
  readonly camera: THREE.Camera | null;
  enter(ctx: GameContext, params?: Record<string, unknown>): Promise<void> | void;
  update(dt: number, elapsed: number): void;
  /** Another scene was pushed on top (hide world-anchored DOM, stop listening to gameplay noise). */
  suspend?(): void;
  /** The scene above popped. `result` is what it passed to scene:pop. */
  resume?(result?: Record<string, unknown>): void;
  /** Runs every unpaused frame while suspended (e.g. the dawn timer keeps ticking). */
  background?(dt: number): void;
  /** False while the player can do nothing (a jump, the busted beat…). The soft-lock watchdog reports when that lasts. Omit in menus / cutscenes. */
  controllable?(): boolean;
  /** Must dispose GPU resources, DOM nodes and bus listeners it created. */
  exit(): void;
}
