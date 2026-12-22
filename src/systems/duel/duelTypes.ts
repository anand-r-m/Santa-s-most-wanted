/** Shared types of the duel simulation (Santa's body, input, setup and the events the scene renders). */
import type { AbilityId, AbilitiesConfig, CombatConfig } from '../combat/combatConfig';
import type { PlayerHealth } from '../combat/health';
import type { DuelEnemyDef, DuelsConfig, MoveDef } from './duelConfig';

export interface SantaBody {
  x: number;
  z: number;
  facing: number;
  /** Dash i-frames. */
  invulnerable: boolean;
  impulse(vx: number, vz: number): void;
  /** Set Santa's velocity outright (Reindeer Charge). */
  drive?(vx: number, vz: number): void;
}

/** What an enemy projectile carries. */
export interface FormData {
  damage: number;
  kind: string;
  net: number;
  knockback: number;
  /** The attack that threw it (perfect dodge counts once per attack). */
  attack: number;
}

export type DuelOutcome = 'win' | 'lose' | 'escape';

export type DuelEvent =
  | { type: 'swing'; combo: number }
  | { type: 'hit'; target: 'enemy' | 'santa'; x: number; z: number; damage: number; kind: string; big: boolean }
  | { type: 'telegraph'; move: MoveDef }
  | { type: 'fire'; move: MoveDef }
  | { type: 'ability'; id: AbilityId }
  | { type: 'denied'; id: string }
  | { type: 'boom'; x: number; z: number }
  | { type: 'shout' }
  | { type: 'blind' }
  | { type: 'glare' }
  | { type: 'backupZone'; x: number; z: number; r: number; seconds: number }
  | { type: 'stun' }
  | { type: 'netted' }
  | { type: 'netBroken' }
  | { type: 'miss'; x: number; z: number }
  | { type: 'charge'; x: number; z: number }
  | { type: 'decoy'; x: number; z: number }
  | { type: 'decoyHit'; x: number; z: number }
  | { type: 'hook'; x: number; z: number; interrupted: boolean }
  /** Diplomatic Immunity: a lost duel became an escape with 1 cookie. */
  | { type: 'saved' }
  /** A dash i-frame beat an attack: "Perfect!". */
  | { type: 'perfect'; x: number; z: number }
  /** Christmas Spirit spent: the Reindeer Stampede cinematic starts. */
  | { type: 'stampede' }
  | { type: 'bossPhase'; phase: 1 | 2 | 3; bark: string }
  | { type: 'bossBark'; bark: string }
  | { type: 'pillarStun'; bark: string }
  | { type: 'end'; outcome: DuelOutcome };

export interface DuelInput {
  attack: boolean;
  /** 1..3 pressed this frame, else 0. */
  ability: 0 | 1 | 2 | 3;
  escape: boolean;
  /** Any button / key press this frame (breaks a net). */
  mash: boolean;
  /** Christmas Spirit (only does something when the meter is full). */
  super: boolean;
}

export const NO_INPUT: DuelInput = { attack: false, ability: 0, escape: false, mash: false, super: false };

export interface DuelSetup {
  cfg: DuelsConfig;
  def: DuelEnemyDef;
  combat: CombatConfig;
  abilities: AbilitiesConfig;
  santa: SantaBody;
  health: PlayerHealth;
  arena: { cx: number; cz: number; r: number };
  /** The three equipped abilities (slot 1..3). Default: the starters. */
  loadout?: AbilityId[];
  /** Ability cooldown multiplier (upgrades). */
  cooldownMul?: number;
  /** Duels Diplomatic Immunity can still save (lost duel → escape with 1 cookie). */
  saves?: number;
  /** Christmas Spirit meter at the start (0..1) and the multiplier on every gain (difficulty). */
  spiritStart?: number;
  spiritGain?: number;
  /** True for the Krampus boss fight. */
  isBoss?: boolean;
  isSolid: (x: number, z: number) => boolean;
  rng: () => number;
}

