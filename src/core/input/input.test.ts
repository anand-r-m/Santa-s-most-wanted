import { describe, expect, it } from 'vitest';
import { Input } from './input';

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
});
