import type { Scenario } from '../types';
import { duelEscape, duelLoss, duelWin } from './duels';
import { arrestQuit, kidWakes, parentCatch, twoCatch } from './catches';
import { dawnDialogue, dawnDuel, dawnExterior, dawnHouse, riddleFail, riddleWipe } from './pressure';
import { pauseTransitions, quitEverywhere } from './pause';
import { controls } from './controls';
import { civilians, visibility } from './civilians';
import { krampusHunt } from './krampusHunt';
import { HONEST } from './honest';
import { fullRun, oldSave, rapidTaps } from './run';

export const SCENARIOS: Scenario[] = [
  duelLoss, duelWin, duelEscape, twoCatch, parentCatch, arrestQuit, kidWakes, riddleFail, riddleWipe,
  dawnExterior, dawnHouse, dawnDuel, dawnDialogue, pauseTransitions, quitEverywhere, fullRun, rapidTaps, oldSave, controls, civilians, visibility, krampusHunt,
  ...HONEST,
];
