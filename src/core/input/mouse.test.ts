import { describe, expect, it } from 'vitest';
import { Input } from './input';
import { attachMouse } from './mouse';

const canvas = { id: 'game-canvas', tagName: 'CANVAS' };
const button = { id: '', tagName: 'BUTTON', classList: { contains: () => false } };

function setup() {
  const bus = new EventTarget();
  const input = new Input();
  attachMouse(input, bus);
  const fire = (type: string, target: object, props: object = {}) => {
    const e = new Event(type, { cancelable: true });
    for (const [k, v] of Object.entries({ target, pointerType: 'mouse', button: 0, buttons: 0, ...props })) Object.defineProperty(e, k, { value: v });
    bus.dispatchEvent(e);
    return e;
  };
  return { input, fire };
}

describe('mouse', () => {
  it('left = attack, right = super, released on pointerup', () => {
    const { input, fire } = setup();
    fire('pointerdown', canvas, { buttons: 1 });
    expect(input.pressed('attack')).toBe(true);
    input.endFrame();
    fire('pointermove', canvas, { button: 2, buttons: 3 }); // second button while the first is held
    expect(input.pressed('super')).toBe(true);
    fire('pointermove', canvas, { button: 2, buttons: 1 });
    expect(input.isDown('super')).toBe(false);
    fire('pointerup', canvas);
    expect(input.isDown('attack')).toBe(false);
  });

  it('clicks on UI and touch pointers do nothing', () => {
    const { input, fire } = setup();
    fire('pointerdown', button, { buttons: 1 });
    fire('pointerdown', canvas, { pointerType: 'touch', buttons: 1 });
    expect(input.pressed('attack')).toBe(false);
  });

  it('blur and pointercancel release; the context menu is blocked', () => {
    const { input, fire } = setup();
    for (const end of ['blur', 'pointercancel']) {
      fire('pointerdown', canvas, { buttons: 1 });
      fire(end, canvas);
      expect(input.isDown('attack')).toBe(false);
    }
    expect(fire('contextmenu', canvas).defaultPrevented).toBe(true);
    expect(fire('contextmenu', { tagName: 'INPUT' }).defaultPrevented).toBe(false);
  });
});
