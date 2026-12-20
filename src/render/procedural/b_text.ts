import * as THREE from 'three';

/** Canvas-text helpers. Browser only: returns null when there is no DOM (tests / Node). */
const texCache = new Map<string, THREE.CanvasTexture>();

export const TYPEWRITER = "'Special Elite', 'Courier Prime', monospace";

export function hasDom(): boolean {
  return typeof document !== 'undefined';
}

/** Draw-once cached CanvasTexture; redraws once when fonts are ready. */
export function canvasTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture | null {
  if (!hasDom()) return null;
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  const fonts = document.fonts;
  if (fonts) {
    void Promise.all([fonts.load("32px 'Special Elite'"), fonts.load("32px 'Courier Prime'")].map((p) => p.catch(() => undefined)))
      .then(() => fonts.ready)
      .then(() => {
        ctx.clearRect(0, 0, w, h);
        draw(ctx, w, h);
        tex.needsUpdate = true;
      })
      .catch(() => undefined);
  }
  return tex;
}

/** Shrink font until text fits maxW. */
export function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number, startPx: number, family = TYPEWRITER): number {
  let px = startPx;
  ctx.font = `${px}px ${family}`;
  while (ctx.measureText(text).width > maxW && px > 8) {
    px -= 2;
    ctx.font = `${px}px ${family}`;
  }
  return px;
}

export function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}
