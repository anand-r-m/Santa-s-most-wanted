/** What a talk-your-way-out outcome does (pure). success / okay: the kid goes back to sleep; anything else (fail): the alarm. */
export interface KidTalkRules { successWake: number; okayWake: number; failWanted: number }

export type TalkOutcome = 'success' | 'okay' | 'fail';

export interface KidTalkEffect {
  outcome: TalkOutcome;
  asleep: boolean;
  /** Wake meter value after the kid lies back down (null on a fail). */
  wakeReset: number | null;
  wanted: number;
  parentComes: boolean;
}

export function kidTalkEffect(outcome: string, r: KidTalkRules): KidTalkEffect {
  if (outcome === 'success') return { outcome, asleep: true, wakeReset: r.successWake, wanted: 0, parentComes: false };
  if (outcome === 'okay') return { outcome, asleep: true, wakeReset: r.okayWake, wanted: 0, parentComes: false };
  return { outcome: 'fail', asleep: false, wakeReset: null, wanted: r.failWanted, parentComes: true };
}
