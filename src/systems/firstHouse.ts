import type { TutorialSave } from '../core/save';

/** Id in `tutorial.seen`: the card about noise inside houses. */
export const FIRST_HOUSE = 'first_house';

/** True exactly once per save (while hints are on): marks the card as seen and persists it. */
export function claimFirstHouse(save: TutorialSave, showHints: boolean, persist: () => void): boolean {
  if (!showHints || save.seen.includes(FIRST_HOUSE)) return false;
  save.seen.push(FIRST_HOUSE);
  persist();
  return true;
}
