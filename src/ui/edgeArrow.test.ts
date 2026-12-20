import { describe, expect, it } from 'vitest';
import { edgeMarker } from './edgeArrow';

const r = { left: 20, top: 80, right: 820, bottom: 320 };

describe('edgeMarker', () => {
  it('is null for targets inside the rect', () => {
    expect(edgeMarker(400, 200, r)).toBeNull();
  });
  it('clamps to the right edge, pointing right', () => {
    const m = edgeMarker(1600, 200, r)!;
    expect(m.x).toBeCloseTo(820);
    expect(m.y).toBeCloseTo(200);
    expect(m.angle).toBeCloseTo(0);
  });
  it('clamps to the top edge, pointing up', () => {
    const m = edgeMarker(420, -500, r)!;
    expect(m.y).toBeCloseTo(80);
    expect(m.angle).toBeCloseTo(-Math.PI / 2);
  });
  it('corner targets land on the rect boundary', () => {
    const m = edgeMarker(2000, 2000, r)!;
    expect(m.x <= 820 + 1e-6 && m.y <= 320 + 1e-6).toBe(true);
    expect(m.x === 820 || m.y === 320).toBe(true);
  });
});
