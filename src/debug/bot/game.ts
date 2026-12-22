/** Read access to scene internals. The bot reads private fields through these casts; it never drives the game with them. */
import type { Grid } from '../../world/grid';
import type { Player } from '../../entities/player';
import type { CameraRig } from '../../render/cameraRig';
import type { StealthLoop } from '../../scenes/exterior/stealthLoop';
import type { DuelLink } from '../../scenes/exterior/duelLink';
import type { RegionLoop } from '../../scenes/exterior/regionLoop';
import type { DuelSim } from '../../systems/duel/duelSim';
import type { Level } from '../../world/levelLoader';
import type { BotGame } from './types';
import type { RiddleLink } from '../../scenes/exterior/riddleLink';
import type { RooftopView } from '../../scenes/exterior/rooftopView';
import type { KeralaView } from '../../scenes/exterior/keralaView';
import type { NorthPoleView } from '../../scenes/exterior/northPoleView';
import type { InteriorFlow } from '../../systems/interiorFlow';
import type { InteriorStealth } from '../../scenes/interior/interiorStealth';

export interface ExteriorView {
  id: 'exterior';
  level: Level;
  player: Player;
  rig: CameraRig;
  stealth: StealthLoop;
  duels: DuelLink;
  region: RegionLoop;
  riddle: RiddleLink;
  rooftops: RooftopView;
  kerala: KeralaView;
  northPole: NorthPoleView;
}
export interface InteriorView {
  id: 'interior';
  player: Player;
  rig: CameraRig;
  plan: { grid: Grid; letter: { x: number; z: number }; hides: { id: string; x0: number; z0: number; x1: number; z1: number }[] };
  flow: InteriorFlow;
  stealth: InteriorStealth;
  built: { drop: { x: number; z: number }; bed: { x: number; z: number } };
  spawn: { x: number; z: number };
  spots: { spot: string | null };
}
export interface DuelView {
  id: 'duel';
  player: Player;
  rig: CameraRig;
  phase: 'vs' | 'fight' | 'end';
  state: DuelSim;
}

const stackOf = (g: BotGame) => (g.scenes as unknown as { stack: { id: string }[] }).stack;

export const sceneIds = (g: BotGame): string[] => stackOf(g).map((s) => s.id);
const find = <T>(g: BotGame, id: string): T | null => (stackOf(g).find((s) => s.id === id) as unknown as T | undefined) ?? null;
export const exterior = (g: BotGame) => find<ExteriorView>(g, 'exterior');
export const interior = (g: BotGame) => find<InteriorView>(g, 'interior');
export const duel = (g: BotGame) => find<DuelView>(g, 'duel');

/** The top scene's walking body, camera and walk grid (null grid = open arena, steer straight). */
export function body(g: BotGame): { player: Player; rig: CameraRig; grid: Grid | null } | null {
  const s = g.scenes.current as unknown as (ExteriorView | InteriorView | DuelView) | null;
  if (!s) return null;
  if (s.id === 'exterior') return { player: s.player, rig: s.rig, grid: s.level.grid };
  if (s.id === 'interior') return { player: s.player, rig: s.rig, grid: s.plan.grid };
  if (s.id === 'duel') return { player: s.player, rig: s.rig, grid: null };
  return null;
}

export const pauseReasons = (g: BotGame): string[] => [...(g.ctx.pause as unknown as { reasons: Set<string> }).reasons];
