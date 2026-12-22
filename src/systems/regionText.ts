/** Region-specific lines for R3 Kerala and R4 North Pole (data/regionText.json), validated at load. */
import { V, type Json } from '../data/validate';
import raw from '../data/regionText.json';

type Outcomes = Record<'success' | 'okay' | 'fail', string>;

export interface RegionText {
  kerala: { sweatBarks: string[]; ferryPrompt: string; ferryBoard: string; carolHidden: string; tourist: string; aunty: Outcomes; grandpa: Outcomes };
  northPole: { promptUnlock: string; promptRescue: string; hudLabel: string; krampusIntro: string; krampusTaunts: string[]; krampusHunt: string; krampusGoal: string };
}

export function parseRegionText(j: Json, file = 'regionText.json'): RegionText {
  const v = new V(file);
  const o = v.obj(j, '$');
  const k = v.obj(o.kerala, 'kerala');
  const n = v.obj(o.northPole, 'northPole');
  const outcomes = (x: Json, p: string): Outcomes => {
    const q = v.obj(x, p);
    return { success: v.str(q.success, `${p}.success`), okay: v.str(q.okay, `${p}.okay`), fail: v.str(q.fail, `${p}.fail`) };
  };
  const barks = v.arr(k.sweatBarks, 'kerala.sweatBarks').map((b, i) => v.str(b, `kerala.sweatBarks[${i}]`));
  if (barks.length === 0) v.fail('kerala.sweatBarks', 'needs at least one line');
  return {
    kerala: {
      sweatBarks: barks, ferryPrompt: v.str(k.ferryPrompt, 'kerala.ferryPrompt'), ferryBoard: v.str(k.ferryBoard, 'kerala.ferryBoard'),
      carolHidden: v.str(k.carolHidden, 'kerala.carolHidden'), tourist: v.str(k.tourist, 'kerala.tourist'),
      aunty: outcomes(k.aunty, 'kerala.aunty'), grandpa: outcomes(k.grandpa, 'kerala.grandpa'),
    },
    northPole: {
      promptUnlock: v.str(n.promptUnlock, 'northPole.promptUnlock'), promptRescue: v.str(n.promptRescue, 'northPole.promptRescue'),
      hudLabel: v.str(n.hudLabel, 'northPole.hudLabel'), krampusIntro: v.str(n.krampusIntro, 'northPole.krampusIntro'),
      krampusTaunts: v.arr(n.krampusTaunts, 'northPole.krampusTaunts').map((b, i) => v.str(b, `northPole.krampusTaunts[${i}]`)),
      krampusHunt: v.str(n.krampusHunt, 'northPole.krampusHunt'), krampusGoal: v.str(n.krampusGoal, 'northPole.krampusGoal'),
    },
  };
}

export const REGION_TEXT = parseRegionText(raw as unknown as Json);
