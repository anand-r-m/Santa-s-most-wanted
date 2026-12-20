import { describe, expect, it } from 'vitest';
import { Input, KEY_BINDINGS } from './input';
import { joystickVector, screenToWorld } from './joystick';

describe('Input', () => {
  it('maps keys to actions with edge detection', () => {
    const i = new Input();
    i.keyDown('Space');
    expect(i.isDown('attack')).toBe(true);
    expect(i.pressed('attack')).toBe(true);
    i.endFrame();
    i.keyDown('Space'); // key repeat
    expect(i.pressed('attack')).toBe(false);
    i.keyUp('Space');
    expect(i.isDown('attack')).toBe(false);
  });

  it('normalises diagonal movement', () => {
    const i = new Input();
    i.keyDown('KeyW');
    i.keyDown('KeyD');
    const a = i.axis();
    expect(Math.hypot(a.x, a.y)).toBeCloseTo(1);
  });

  it('merges the virtual joystick', () => {
    const i = new Input();
    i.setVirtualAxis(0.5, 0);
    expect(i.axis().x).toBeCloseTo(0.5);
    i.setVirtual('dash', true);
    expect(i.pressed('dash')).toBe(true);
  });

  it('binds every documented key', () => {
    const want: Record<string, string> = {
      KeyW: 'up', ArrowUp: 'up', KeyA: 'left', ArrowLeft: 'left', KeyS: 'down', ArrowDown: 'down', KeyD: 'right', ArrowRight: 'right',
      ShiftLeft: 'dash', ShiftRight: 'dash', KeyJ: 'attack', Space: 'attack',
      Digit1: 'ability1', Digit2: 'ability2', Digit3: 'ability3', KeyE: 'interact', Escape: 'pause',
    };
    for (const [k, a] of Object.entries(want)) expect(KEY_BINDINGS[k]).toBe(a);
  });

  it('opposite keys cancel and releaseAll clears movement', () => {
    const i = new Input();
    i.keyDown('KeyA');
    i.keyDown('KeyD');
    expect(i.axis().x).toBe(0);
    i.keyUp('KeyA');
    expect(i.axis().x).toBe(1);
    i.releaseAll();
    expect(i.axis()).toEqual({ x: 0, y: 0 });
  });
});

describe('joystick', () => {
  it('applies the dead zone, flips y and clamps to 1', () => {
    expect(joystickVector(2, 2, 56, 0.14)).toEqual({ x: 0, y: 0 });
    const up = joystickVector(0, -56, 56, 0.14);
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(1);
    const far = joystickVector(300, 0, 56, 0.14);
    expect(far.x).toBeCloseTo(1);
    const half = joystickVector(28, 0, 56, 0);
    expect(half.x).toBeCloseTo(0.5);
  });
  it('maps screen-up to the camera forward direction', () => {
    const w = screenToWorld(0, 1, { x: 1, z: 0 }, { x: -0.7, z: -0.7 });
    expect(w).toEqual({ x: -0.7, z: -0.7 });
  });
});
