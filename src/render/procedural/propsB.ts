import type { FactoryMap } from '../../core/assets/registry';
import { surveillanceDrone, searchlight, scannerGate, smartSpeaker } from './b_detect';
import { gastBarrier, gastSign, elfPen } from './b_gast';
import { wantedPoster } from './b_poster';
import { krampus, krampusBell } from './b_krampus';
import { neonSign, waterTower, candyCaneTower } from './b_city';
import { acUnit, skylight, rooftopAntenna, electricHeater, balconyDoor, houseCat } from './b_rooftop';
import {
  keralaHouse,
  keralaShop,
  bananaPlant,
  vallamBoat,
  woodStoveVent,
  keralaCradle,
  keralaNativity,
  easyChair,
  ferryJetty,
} from './b_kerala';

/** Group B procedural props. See kit.ts for the contract. */
export const PROPS_B: FactoryMap = {
  surveillanceDrone, gastBarrier, gastSign, searchlight, wantedPoster, krampus,
  scannerGate, neonSign, waterTower, candyCaneTower, elfPen, krampusBell, smartSpeaker,
  acUnit, skylight, rooftopAntenna, electricHeater, balconyDoor, houseCat,
  keralaHouse, keralaShop, bananaPlant, vallamBoat, woodStoveVent,
  keralaCradle, keralaNativity, easyChair, ferryJetty,
};
