/** What is really on screen: is the canvas one flat colour, and does an opaque empty element hide everything? DOM / canvas reads only. */

const W = 16, H = 9;
let small: CanvasRenderingContext2D | null = null;

/** Call right after rendering, in the same task (the drawing buffer is cleared afterwards). Null when it can't be read. */
export function canvasIsFlat(canvas: HTMLCanvasElement): boolean | null {
  if (!small) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    small = c.getContext('2d', { willReadFrequently: true });
  }
  if (!small || canvas.width === 0 || canvas.height === 0) return null;
  try {
    small.drawImage(canvas, 0, 0, W, H);
    const d = small.getImageData(0, 0, W, H).data;
    for (let ch = 0; ch < 3; ch++) {
      let lo = 255, hi = 0;
      for (let i = ch; i < d.length; i += 4) {
        lo = Math.min(lo, d[i]!);
        hi = Math.max(hi, d[i]!);
      }
      if (hi - lo > 2) return false;
    }
    return true;
  } catch {
    return null;
  }
}

/**
 * The class of an empty, opaque element that covers the whole viewport (a stuck flash, fade, wipe or cover), or null.
 * Real screens are never empty; anything on top of the cover with content of its own (the pause menu…) doesn't count here.
 */
export function opaqueCover(): string | null {
  const w = window.innerWidth, hh = window.innerHeight;
  for (const el of document.querySelectorAll<HTMLElement>('#ui *, body > div')) {
    if (el.childElementCount > 0 || el.textContent || el.offsetWidth < w * 0.98 || el.offsetHeight < hh * 0.98) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const solid = cs.backgroundColor !== 'transparent' && !/,\s*0(\.\d+)?\)$/.test(cs.backgroundColor);
    const wipe = cs.backgroundImage.startsWith('conic-gradient') && !cs.clipPath.startsWith('circle(0%');
    if (!solid && !wipe) continue;
    let o = 1;
    for (let e: HTMLElement | null = el; e && o > 0; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    if (o > 0.95) return el.className || el.style.cssText.slice(0, 60) || el.tagName;
  }
  return null;
}
