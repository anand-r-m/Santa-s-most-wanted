/**
 * The player's progression, one object for the whole game (ctx.progress): completed regions + best ratings, owned upgrades
 * (→ `mods`), unlocked abilities and the equipped loadout. It edits the SaveData in place and persists on `persist()`.
 */
import type { RegionStats, SaveData } from './save';
import { Modifiers } from '../systems/modifiers';
import { difficultyEffects } from '../systems/difficulty';
import { effectsOf, type UpgradesFile } from '../systems/upgrades';
import { validateLoadout } from '../systems/loadout';
import { bestRating, RATING_ORDER, type RatingId } from '../systems/rating';
import { betterOrEqual, runTotals, type RunTotals } from '../systems/runTotals';
import type { RegionDef } from '../systems/regions';

export interface ProgressOptions {
  regions: RegionDef[];
  upgrades: UpgradesFile;
  starters: string[];
  /** Every ability id that exists (for "unlock all"). */
  allAbilities: string[];
  write: (d: SaveData) => void;
}

export class Progress {
  readonly mods = new Modifiers();

  constructor(readonly data: SaveData, private o: ProgressOptions) {
    this.normalise();
  }

  /** Repair the loadout / abilities after loading or changing them, and rebuild the modifiers. */
  private normalise(): void {
    const d = this.data;
    // Ids that don't exist (an old or edited save) would break the duel UI.
    const known = (a: string[]) => a.filter((id) => this.o.allAbilities.includes(id));
    d.abilities = known(d.abilities);
    d.loadout = known(d.loadout);
    for (const s of this.o.starters) if (!d.abilities.includes(s)) d.abilities.push(s);
    d.loadout = validateLoadout(d.loadout, d.abilities, this.o.starters);
    this.refreshMods();
  }

  /** Upgrades + difficulty → `mods`. Call after either changes. */
  refreshMods(): void {
    this.mods.rebuild([...difficultyEffects(this.data.settings.difficulty), ...effectsOf(this.data.upgrades, this.o.upgrades)]);
  }

  get completed(): Set<string> {
    return new Set(Object.keys(this.data.completed));
  }
  get upgrades(): readonly string[] {
    return this.data.upgrades;
  }
  get abilities(): readonly string[] {
    return this.data.abilities;
  }
  get loadout(): readonly string[] {
    return this.data.loadout;
  }
  hasUpgrade(id: string): boolean {
    return this.data.upgrades.includes(id);
  }
  bestRating(regionId: string): RatingId | undefined {
    return this.data.completed[regionId];
  }

  /** Record a finished region: keeps the best rating, unlocks the region's ability. */
  completeRegion(regionId: string, rating: RatingId, stats?: RegionStats): { newAbility: string | null; newBest: boolean } {
    const region = this.o.regions.find((r) => r.id === regionId);
    const prev = this.data.completed[regionId];
    const best = bestRating(prev, rating)!;
    if (stats && betterOrEqual(rating, prev)) this.data.stats[regionId] = { ...stats };
    this.data.completed[regionId] = best;
    let newAbility: string | null = null;
    if (region?.unlocks && !this.data.abilities.includes(region.unlocks)) {
      this.data.abilities.push(region.unlocks);
      newAbility = region.unlocks;
    }
    if (regionId === 'r4_pole') {
      this.data.gameComplete = true;
      this.data.newGamePlus = true;
    }
    this.normalise();
    return { newAbility, newBest: !prev || RATING_ORDER.indexOf(rating) > RATING_ORDER.indexOf(prev) };
  }

  /** The "Breaking news" intro auto-plays once, on a brand-new game. */
  get needsIntro(): boolean {
    return !this.data.introSeen && Object.keys(this.data.completed).length === 0;
  }

  markIntroSeen(): void {
    if (this.data.introSeen) return;
    this.data.introSeen = true;
    this.persist();
  }

  /** Whole-run numbers for the ending results. */
  totals(): RunTotals {
    return runTotals(this.data.stats, this.data.completed);
  }

  get gameComplete(): boolean {
    return this.data.gameComplete === true;
  }

  get newGamePlus(): boolean {
    return this.data.newGamePlus === true;
  }

  addUpgrade(id: string): void {
    if (!this.data.upgrades.includes(id)) this.data.upgrades.push(id);
    this.normalise();
  }

  setLoadout(ids: readonly string[]): void {
    this.data.loadout = [...ids];
    this.normalise();
  }

  unlockAllAbilities(): void {
    for (const a of this.o.allAbilities) if (!this.data.abilities.includes(a)) this.data.abilities.push(a);
    this.normalise();
  }

  /** Forget all progress (settings stay). */
  reset(): void {
    const d = this.data;
    d.completed = {};
    d.stats = {};
    d.introSeen = false;
    d.upgrades = [];
    d.abilities = [...this.o.starters];
    d.loadout = [...this.o.starters];
    // In place: the Tutorial holds this object. A reset replays the tips.
    d.tutorial.seen.length = 0;
    d.tutorial.skipped = false;
    d.tutorial.done = false;
    this.normalise();
    this.persist();
  }

  persist(): void {
    this.o.write(this.data);
  }
}
