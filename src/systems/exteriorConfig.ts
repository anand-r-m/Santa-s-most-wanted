/** data/exterior.json: Santa's landing, silhouettes behind scenery, red threat markers, where reinforcements may appear. */
import { V, type Json } from '../data/validate';
import exteriorJson from '../data/exterior.json';

export interface ExteriorConfig {
  arrival: { delaySeconds: number; dropSeconds: number; totalSeconds: number; height: number; puffs: number; ringRadius: number; ringColor: string };
  silhouette: { santa: string; enemy: string; biasMeters: number };
  threats: { max: number; size: number; inset: number; nearMeters: number; farMeters: number; nearHz: number; farHz: number; pulseScale: number };
  reinforce: { viewMargin: number; retrySeconds: number };
  krampus: {
    scale: number; paceMeters: number; paceHz: number;
    intro: { delaySeconds: number; seconds: number; easeSeconds: number };
    hunt: { roarSeconds: number; startSpeed: number; rampPerSecond: number; maxSpeed: number; catchRadius: number; forceSeconds: number; strideMeters: number; shake: number };
  };
}

export function parseExterior(raw: Json, file = 'exterior.json'): ExteriorConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const nums = <K extends string>(x: Json, p: string, keys: readonly K[]): Record<K, number> => {
    const r = v.obj(x, p);
    return Object.fromEntries(keys.map((k) => [k, v.num(r[k], `${p}.${k}`, 0)])) as Record<K, number>;
  };
  const a = v.obj(o.arrival, 'arrival'), s = v.obj(o.silhouette, 'silhouette');
  const arrival = { ...nums(a, 'arrival', ['delaySeconds', 'dropSeconds', 'totalSeconds', 'height', 'puffs', 'ringRadius'] as const), ringColor: v.color(a.ringColor, 'arrival.ringColor') };
  if (arrival.dropSeconds <= 0 || arrival.totalSeconds <= arrival.delaySeconds + arrival.dropSeconds) v.fail('arrival.totalSeconds', 'must be longer than delaySeconds + dropSeconds');
  const threats = nums(o.threats, 'threats', ['max', 'size', 'inset', 'nearMeters', 'farMeters', 'nearHz', 'farHz', 'pulseScale'] as const);
  if (threats.farMeters <= threats.nearMeters) v.fail('threats.farMeters', 'must be more than nearMeters');
  const k = v.obj(o.krampus, 'krampus');
  return {
    arrival,
    silhouette: { santa: v.color(s.santa, 'silhouette.santa'), enemy: v.color(s.enemy, 'silhouette.enemy'), biasMeters: v.num(s.biasMeters, 'silhouette.biasMeters', 0) },
    threats,
    reinforce: nums(o.reinforce, 'reinforce', ['viewMargin', 'retrySeconds'] as const),
    krampus: {
      ...nums(k, 'krampus', ['scale', 'paceMeters', 'paceHz'] as const),
      intro: nums(k.intro, 'krampus.intro', ['delaySeconds', 'seconds', 'easeSeconds'] as const),
      hunt: nums(k.hunt, 'krampus.hunt', ['roarSeconds', 'startSpeed', 'rampPerSecond', 'maxSpeed', 'catchRadius', 'forceSeconds', 'strideMeters', 'shake'] as const),
    },
  };
}

export const EXTERIOR = parseExterior(exteriorJson);
