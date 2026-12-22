import type { EventBus } from '../../core/events';
import type { FlowStateName, GameFlow } from '../../core/gameFlow';
import type { Progress } from '../../core/progress';
import type { GameContext } from '../../scenes/Scene';
import type { SceneManager } from '../../scenes/SceneManager';
import type { Driver } from './driver';

/** What src/main.ts hands to `startBot`. */
export interface BotGame {
  bus: EventBus;
  scenes: SceneManager;
  ctx: GameContext;
  flow: GameFlow;
  progress: Progress;
}

/** The crash recorder's API (window.__crash). May be absent. */
export interface CrashFailure {
  kind: 'error' | 'watchdog' | 'context';
  code: string;
  message: string;
  stack?: string;
  flow: string;
  scenes: string[];
  events: string[];
}
export interface CrashApi {
  failures: CrashFailure[];
  clear(): void;
  log(): string;
}

export interface Resources {
  listeners: number;
  geometries: number;
  textures: number;
  dom: number;
  /** MB, after a forced GC when the browser allows it (else 0 / imprecise). */
  heap: number;
}

export interface Scenario {
  id: string;
  name: string;
  /** Named steps go through `d.step(name)`; the last one must call `d.assertClean(…)`. */
  run(d: Driver): Promise<void>;
}

export interface Expected {
  flow: FlowStateName;
  scenes: string[];
}

export interface RunResult {
  id: string;
  ok: boolean;
  /** The last step entered. */
  step: string;
  error?: string;
  ms: number;
  failures: CrashFailure[];
  errors: string[];
  state: Record<string, unknown>;
  crashLog: string;
}
