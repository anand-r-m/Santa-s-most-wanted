import { V, type Json } from '../data/validate';
import type { Modifiers } from '../systems/modifiers';
import { parseCombat, type CombatConfig } from '../systems/combat/combatConfig';

export interface PlayerConfig {
  walkSpeed: number;
  runSpeed: number;
  accel: number;
  decel: number;
  /** Half-width of the AABB (m). */
  radius: number;
  turnRate: number;
  dash: { speed: number; duration: number; cooldown: number; invuln: number };
  camera: { lookAhead: number; lookAheadRate: number; boundsMargin: number };
  touch: { joystickRadius: number; deadzone: number };
  hintSeconds: number;
  combat: CombatConfig;
}

/** Santa's config with the owned upgrades applied (run speed, dash cooldown). Scenes build the Player from this. */
export function modPlayerConfig(c: PlayerConfig, mods: Modifiers): PlayerConfig {
  return { ...c, runSpeed: mods.get('speed.run', c.runSpeed), dash: { ...c.dash, cooldown: mods.get('dash.cooldown', c.dash.cooldown) } };
}

export function parsePlayer(raw: Json, file = 'player.json'): PlayerConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const d = v.obj(o.dash, 'dash');
  const c = v.obj(o.camera, 'camera');
  const t = v.obj(o.touch, 'touch');
  const walkSpeed = v.num(o.walkSpeed, 'walkSpeed', 0.1);
  const runSpeed = v.num(o.runSpeed, 'runSpeed', 0.1);
  if (walkSpeed >= runSpeed) v.fail('walkSpeed', 'must be below runSpeed');
  return {
    walkSpeed,
    runSpeed,
    accel: v.num(o.accel, 'accel', 0.1),
    decel: v.num(o.decel, 'decel', 0.1),
    radius: v.num(o.radius, 'radius', 0.05, 0.49),
    turnRate: v.num(o.turnRate, 'turnRate', 0),
    dash: {
      speed: v.num(d.speed, 'dash.speed', 0.1),
      duration: v.num(d.duration, 'dash.duration', 0.01),
      cooldown: v.num(d.cooldown, 'dash.cooldown', 0),
      invuln: v.num(d.invuln, 'dash.invuln', 0),
    },
    camera: {
      lookAhead: v.num(c.lookAhead, 'camera.lookAhead', 0),
      lookAheadRate: v.num(c.lookAheadRate, 'camera.lookAheadRate', 0),
      boundsMargin: v.num(c.boundsMargin, 'camera.boundsMargin', 0),
    },
    touch: {
      joystickRadius: v.num(t.joystickRadius, 'touch.joystickRadius', 20),
      deadzone: v.num(t.deadzone, 'touch.deadzone', 0, 0.9),
    },
    hintSeconds: v.num(o.hintSeconds, 'hintSeconds', 0),
    combat: parseCombat(v, o.combat),
  };
}
