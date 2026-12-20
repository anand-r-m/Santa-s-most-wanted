import { describe, expect, it } from 'vitest';
import { fitZoom, roomScreenSize } from './cameraFit';
import { ROOMS } from '../scenes/interior/rooms';
import { INTERIOR } from '../systems/interiorData';
import settings from '../data/settings.json';

const cam = settings.camera;
const T = ROOMS[INTERIOR.defaultRoom]!;
const input = (viewHeight: number, aspect: number) => ({ w: T.w, h: T.h, wallHeight: INTERIOR.walls.backHeight, pitchDeg: cam.pitchDeg, yawDeg: cam.yawDeg, viewHeight, aspect, margin: INTERIOR.camera.fitMargin });

describe('interior camera fit', () => {
  it('screen size of a square room at yaw 45°: width = diagonal, height = diagonal·sin(pitch) + wall', () => {
    const s = roomScreenSize({ w: 10, h: 10, wallHeight: 2, pitchDeg: 40, yawDeg: 45 });
    expect(s.width).toBeCloseTo(10 * Math.SQRT2);
    expect(s.height).toBeCloseTo(10 * Math.SQRT2 * Math.sin((40 * Math.PI) / 180) + 2 * Math.cos((40 * Math.PI) / 180));
  });

  it('the whole house fits on a phone in landscape (and on desktop) at the chosen zoom', () => {
    for (const [vh, aspect] of [[cam.viewHeightMobile, 844 / 390], [cam.viewHeightMobile, 667 / 375], [cam.viewHeight, 16 / 9], [cam.viewHeight, 4 / 3]] as const) {
      const z = fitZoom(input(vh, aspect), INTERIOR.camera.zoom);
      const s = roomScreenSize({ w: T.w, h: T.h, wallHeight: INTERIOR.walls.backHeight, pitchDeg: cam.pitchDeg, yawDeg: cam.yawDeg });
      expect(s.height).toBeLessThanOrEqual(vh / z + 1e-6);
      expect(s.width).toBeLessThanOrEqual((vh / z) * aspect + 1e-6);
    }
  });

  it('zooms in no further than the configured zoom for a small room', () => {
    const small = { ...input(16, 2), w: 5, h: 5 };
    expect(fitZoom(small, 1.6)).toBe(1.6);
  });
});
