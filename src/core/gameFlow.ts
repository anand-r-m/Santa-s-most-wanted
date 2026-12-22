/**
 * The game's top-level state machine:
 *   home → region (exterior / interiors / duels) → summary → draft → home → … → ending → home
 * (home = the home screen: Play / Levels / Loadout / Settings over the 3D cabin)
 * `flowStep` is the pure transition table; `GameFlow` applies it, does the bookkeeping (rating, unlocks, autosave) and asks the
 * SceneManager for the matching scene through the bus. Scenes only emit `flow:event`.
 */
import type { EventBus } from './events';
import type { Progress } from './progress';
import { allCompleted, isEnterable, regionById, type RegionDef } from '../systems/regions';
import { rate, type RatingConfig, type RatingId } from '../systems/rating';
import type { RegionResult } from '../systems/runStats';

export interface SummaryInfo {
  result: RegionResult;
  rating: RatingId;
  newAbility: string | null;
  newBest: boolean;
}

export type FlowState =
  | { name: 'home' }
  | { name: 'region'; regionId: string; attempt: number }
  | { name: 'summary'; regionId: string; info: SummaryInfo }
  | { name: 'draft'; regionId: string }
  | { name: 'ending' };

export type FlowStateName = FlowState['name'];

export type FlowEvent =
  | { type: 'fly'; regionId: string }
  /** The exterior finished the region (all gifts delivered). */
  | { type: 'regionDone'; result: RegionResult }
  /** Arrest or dawn failure: restart the current region (upgrades and unlocks are kept). */
  | { type: 'retry' }
  | { type: 'summaryContinue' }
  | { type: 'draftDone' }
  | { type: 'endingDone' }
  | { type: 'toHome' }
  /** Debug / URL jumps. */
  | { type: 'goto'; to: 'home' | 'ending' | 'draft' }
  | { type: 'enterRegion'; regionId: string }
  /** Debug: finish a region from any state. */
  | { type: 'forceComplete'; result: RegionResult };

export interface FlowGuards {
  canEnter(regionId: string): boolean;
  /** The whole route is done and `regionId` is its final region (after that draft: go to the ending). */
  routeDone(regionId: string): boolean;
  /** Summary payload for a finished region. */
  summarise(result: RegionResult): SummaryInfo;
}

/** Pure transition. Unknown / illegal events return the same state. */
export function flowStep(s: FlowState, e: FlowEvent, g: FlowGuards): FlowState {
  switch (e.type) {
    case 'fly':
      return s.name === 'home' && g.canEnter(e.regionId) ? { name: 'region', regionId: e.regionId, attempt: 1 } : s;
    case 'regionDone':
      return s.name === 'region' && s.regionId === e.result.regionId ? { name: 'summary', regionId: s.regionId, info: g.summarise(e.result) } : s;
    case 'retry':
      return s.name === 'region' ? { ...s, attempt: s.attempt + 1 } : s;
    case 'summaryContinue':
      return s.name === 'summary' ? { name: 'draft', regionId: s.regionId } : s;
    case 'draftDone':
      return s.name === 'draft' ? (g.routeDone(s.regionId) ? { name: 'ending' } : { name: 'home' }) : s;
    case 'endingDone':
      return s.name === 'ending' ? { name: 'home' } : s;
    case 'toHome':
      return s.name === 'home' ? s : { name: 'home' };
    case 'goto':
      return e.to === 'draft' ? { name: 'draft', regionId: 'debug' } : { name: e.to };
    case 'forceComplete':
      return { name: 'summary', regionId: e.result.regionId, info: g.summarise(e.result) };
    case 'enterRegion':
      return { name: 'region', regionId: e.regionId, attempt: 1 };
  }
}

export class GameFlow {
  state: FlowState = { name: 'home' };
  private offs: (() => void)[];

  constructor(private bus: EventBus, private progress: Progress, private regions: RegionDef[], private rating: RatingConfig) {
    this.offs = [bus.on('flow:event', (e) => this.dispatch(e))];
  }

  private guards(): FlowGuards {
    const done = () => this.progress.completed;
    return {
      canEnter: (id) => {
        const r = regionById(id, this.regions);
        return !!r && isEnterable(r, done(), this.regions);
      },
      // Replaying an earlier region after the finale goes home, not to the ending again (BUGS.md B26).
      routeDone: (id) => allCompleted(done(), this.regions) && (id === 'debug' || id === this.regions.filter((r) => r.available).at(-1)?.id),
      summarise: (result) => {
        const rating = rate(this.rating, {
          delivered: result.delivered, right: result.right, spotted: result.spotted, woken: result.woken, duelsWon: result.duelsWon,
          timeFraction: result.dawnSeconds > 0 ? result.secondsLeft / result.dawnSeconds : 0,
        });
        // Autosave happens here: the region counts as done the moment its summary is shown.
        const { newAbility, newBest } = this.progress.completeRegion(result.regionId, rating);
        this.progress.persist();
        return { result, rating, newAbility, newBest };
      },
    };
  }

  /** Apply an event; returns true if the state changed (a retry counts). */
  dispatch(e: FlowEvent): boolean {
    const prev = this.state;
    const next = flowStep(prev, e, this.guards());
    if (next === prev) return false;
    this.state = next;
    this.enter(next);
    return true;
  }

  /** Ask the SceneManager for the scene of a state. */
  private enter(s: FlowState): void {
    this.bus.emit('flow:state', s);
    const to = (id: 'home' | 'summary' | 'draft' | 'ending' | 'exterior', params?: Record<string, unknown>) => this.bus.emit('scene:change', { to: id, params });
    switch (s.name) {
      case 'home': return to('home');
      case 'region': {
        const level = regionById(s.regionId, this.regions)?.level ?? s.regionId;
        return to('exterior', { level, regionId: s.regionId, attempt: s.attempt });
      }
      case 'summary': return to('summary', { ...s.info } as unknown as Record<string, unknown>);
      case 'draft': return to('draft', { regionId: s.regionId });
      case 'ending': return to('ending');
    }
  }

  dispose(): void {
    for (const o of this.offs) o();
    this.offs = [];
  }
}
