/** The demo-video flag (`?demo=1`, `?demo=autoplay`). Tiny on purpose: main.ts imports it; everything else in src/demo loads only with the flag. */
import { freshSave, type SaveData } from '../core/save';
import { mulberry32 } from '../core/rng';
import type { Settings } from '../core/settings';

export type DemoMode = 'off' | 'menu' | 'autoplay';

export function demoMode(params: URLSearchParams): DemoMode {
  if (!params.has('demo')) return 'off';
  return params.get('demo') === 'autoplay' ? 'autoplay' : 'menu';
}

/** A throw-away save: the player's own progress is never read or written in demo mode. No tutorial chips over the callouts. */
export function demoSave(settings: Settings, starters: readonly string[]): SaveData {
  const s = freshSave({ ...settings, showHints: false }, starters);
  s.tutorial = { seen: ['first_house'], skipped: true, done: true };
  s.introSeen = true;
  return s;
}

/** Same seed, same patrol pauses, charges and dialogue picks in every take. */
export function seedRandom(seed: number): void {
  Math.random = mulberry32(seed);
}
