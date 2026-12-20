import { describe, expect, it } from 'vitest';
import { fullscreenPolicy, shouldShowIosTip, type PlatformInfo } from './platform';

const base: PlatformInfo = { ios: false, standalone: false, canFullscreen: true, coarse: false };

describe('fullscreenPolicy', () => {
  it('desktop gets a button, Android gets auto, iPhone and installed apps get nothing', () => {
    expect(fullscreenPolicy(base)).toBe('button');
    expect(fullscreenPolicy({ ...base, coarse: true })).toBe('auto');
    expect(fullscreenPolicy({ ...base, ios: true, canFullscreen: false, coarse: true })).toBe('none');
    expect(fullscreenPolicy({ ...base, coarse: true, standalone: true })).toBe('none');
  });
});

describe('shouldShowIosTip', () => {
  const iphone: PlatformInfo = { ios: true, standalone: false, canFullscreen: false, coarse: true };
  it('only on iOS browser tabs, once', () => {
    expect(shouldShowIosTip(iphone, false)).toBe(true);
    expect(shouldShowIosTip(iphone, true)).toBe(false);
    expect(shouldShowIosTip({ ...iphone, standalone: true }, false)).toBe(false);
    expect(shouldShowIosTip(base, false)).toBe(false);
    expect(shouldShowIosTip({ ...base, coarse: true }, false)).toBe(false);
  });
});
