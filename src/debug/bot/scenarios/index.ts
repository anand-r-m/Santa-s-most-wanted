import type { Scenario } from '../types';
import { duelEscape, duelLoss, duelWin } from './duels';

export const SCENARIOS: Scenario[] = [duelLoss, duelWin, duelEscape];
