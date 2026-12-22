import type { Scenario } from '../types';
import { duelEscape, duelLoss, duelWin } from './duels';
import { kidWakes, parentCatch, twoCatch } from './catches';
import { dawnDialogue, dawnDuel, dawnExterior, dawnHouse, riddleFail, riddleWipe } from './pressure';
import { pauseTransitions, quitEverywhere } from './pause';
import { fullRun, oldSave, rapidTaps } from './run';

export const SCENARIOS: Scenario[] = [
  duelLoss, duelWin, duelEscape, twoCatch, parentCatch, kidWakes, riddleFail, riddleWipe,
  dawnExterior, dawnHouse, dawnDuel, dawnDialogue, pauseTransitions, quitEverywhere, fullRun, rapidTaps, oldSave,
];
