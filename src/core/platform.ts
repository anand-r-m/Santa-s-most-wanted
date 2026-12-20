/** Platform sniffing for fullscreen / install behaviour. The decisions are pure functions so they are unit-tested. */

export type FullscreenPolicy = 'auto' | 'button' | 'none';

export interface PlatformInfo {
  ios: boolean;
  /** Running as an installed app (home-screen PWA): already fullscreen/standalone. */
  standalone: boolean;
  /** The Element Fullscreen API exists (false on iPhone Safari). */
  canFullscreen: boolean;
  /** Primary pointer is a finger. */
  coarse: boolean;
}

/**
 * auto   = touch devices with the API (Android): enter on the first tap, no button.
 * button = desktop: small button + F key.
 * none   = installed PWA, or no API (iPhone): never show a fullscreen control.
 */
export function fullscreenPolicy(p: PlatformInfo): FullscreenPolicy {
  if (p.standalone || !p.canFullscreen) return 'none';
  return p.coarse ? 'auto' : 'button';
}

/** One-time "Add to Home Screen" tip: iOS browser tab only. */
export function shouldShowIosTip(p: PlatformInfo, dismissed: boolean): boolean {
  return p.ios && !p.standalone && !p.canFullscreen && !dismissed;
}

export function detectPlatform(): PlatformInfo {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const mm = (q: string) => window.matchMedia?.(q).matches ?? false;
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || mm('(display-mode: fullscreen)') || mm('(display-mode: standalone)');
  const el = document.documentElement;
  const canFullscreen = document.fullscreenEnabled === true && typeof el.requestFullscreen === 'function';
  return { ios, standalone, canFullscreen, coarse: mm('(pointer: coarse)') };
}
