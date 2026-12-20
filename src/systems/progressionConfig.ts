/** data/progression.json: starter abilities, rating, flow numbers and every line of the progression screens. */
import { V, type Json } from '../data/validate';
import { parseRating, type RatingConfig } from './rating';
import progressionJson from '../data/progression.json';

export interface ProgressionText {
  home: Record<'title1' | 'title2' | 'subtitle' | 'play' | 'next' | 'replay' | 'levels' | 'loadout' | 'settings' | 'held' | 'none' | 'keys' | 'version' | 'takeoff', string>;
  levels: Record<'title' | 'completed' | 'available' | 'locked' | 'soon' | 'best' | 'close' | 'hint' | 'night', string>;
  settings: Record<'title' | 'music' | 'sfx' | 'shake' | 'fullscreen' | 'on' | 'off' | 'enter' | 'exit' | 'reset' | 'resetHint' | 'confirmTitle' | 'confirmBody' | 'yes' | 'no' | 'close', string>;
  summary: Record<'kicker' | 'gifts' | 'right' | 'spotted' | 'woken' | 'duels' | 'time' | 'ratingTitle' | 'kidsTitle' | 'newAbility' | 'best' | 'continue' | 'allRight', string>;
  draft: Record<'kicker' | 'title' | 'hint' | 'confirm' | 'empty', string>;
  loadout: Record<'title' | 'hint' | 'slot' | 'locked' | 'close' | 'cooldown', string>;
  ending: Record<'title' | 'body' | 'back', string>;
}

export interface ProgressionConfig {
  starterAbilities: string[];
  rating: RatingConfig;
  flySeconds: number;
  text: ProgressionText;
}

export function parseProgression(raw: Json, file = 'progression.json'): ProgressionConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const t = v.obj(o.text, 'text');
  const group = <K extends string>(name: string, keys: readonly K[]): Record<K, string> => {
    const g = v.obj(t[name], `text.${name}`);
    return Object.fromEntries(keys.map((k) => [k, v.str(g[k], `text.${name}.${k}`)])) as Record<K, string>;
  };
  return {
    starterAbilities: v.arr(o.starterAbilities, 'starterAbilities').map((a, i) => v.str(a, `starterAbilities[${i}]`)),
    rating: parseRating(o.rating, file),
    flySeconds: v.num(v.obj(o.flow, 'flow').flySeconds, 'flow.flySeconds', 0.2, 10),
    text: {
      home: group('home', ['title1', 'title2', 'subtitle', 'play', 'next', 'replay', 'levels', 'loadout', 'settings', 'held', 'none', 'keys', 'version', 'takeoff'] as const),
      levels: group('levels', ['title', 'completed', 'available', 'locked', 'soon', 'best', 'close', 'hint', 'night'] as const),
      settings: group('settings', ['title', 'music', 'sfx', 'shake', 'fullscreen', 'on', 'off', 'enter', 'exit', 'reset', 'resetHint', 'confirmTitle', 'confirmBody', 'yes', 'no', 'close'] as const),
      summary: group('summary', ['kicker', 'gifts', 'right', 'spotted', 'woken', 'duels', 'time', 'ratingTitle', 'kidsTitle', 'newAbility', 'best', 'continue', 'allRight'] as const),
      draft: group('draft', ['kicker', 'title', 'hint', 'confirm', 'empty'] as const),
      loadout: group('loadout', ['title', 'hint', 'slot', 'locked', 'close', 'cooldown'] as const),
      ending: group('ending', ['title', 'body', 'back'] as const),
    },
  };
}

export const PROGRESSION = parseProgression(progressionJson);

/** "Fly to {name} ›" → "Fly to Big City ›". */
export function fmt(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
