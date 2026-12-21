/**
 * Neighbourhood Aunty dialogue outcomes (R3 Kerala). Pure logic.
 * - success (good answer): charmed, gives Santa plum cake (heal 1)
 * - okay: long story, costs ~10 s of dawn time
 * - fail: loudly tells the whole street (big noise burst + Wanted +2)
 */

export interface AuntyEffect {
  outcome: 'success' | 'okay' | 'fail';
  heal: number;
  dawnPenalty: number;
  noiseRadius: number;
  wanted: number;
  pop: string;
}

export function auntyEffect(outcome: string): AuntyEffect {
  if (outcome === 'success') {
    return {
      outcome: 'success',
      heal: 1,
      dawnPenalty: 0,
      noiseRadius: 0,
      wanted: 0,
      pop: 'Plum cake! (+1 cookie)',
    };
  }
  if (outcome === 'okay') {
    return {
      outcome: 'okay',
      heal: 0,
      dawnPenalty: 10,
      noiseRadius: 0,
      wanted: 0,
      pop: 'Long story… (−10 s)',
    };
  }
  return {
    outcome: 'fail',
    heal: 0,
    dawnPenalty: 0,
    noiseRadius: 14,
    wanted: 2,
    pop: 'AYYO! WHOLE STREET HEARD!',
  };
}
