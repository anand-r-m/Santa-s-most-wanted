/**
 * Shared glowing-window material. The pane carries a dark mullion cross + a soft vignette (one tiny canvas texture) so
 * the frame stays readable, and the emissive is scaled down so bloom gives a warm halo instead of a flat orange blob.
 */
import * as THREE from 'three';

/** Multiplies every window `emissiveIntensity` coming from data (lighting presets / region json). */
export const WINDOW_EMISSIVE_SCALE = 0.7;

let tex: THREE.Texture | null = null;

function paneTexture(): THREE.Texture {
  if (tex) return tex;
  if (typeof document === 'undefined') {
    // Headless (unit tests): a plain white texel, same material setup.
    tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    tex.needsUpdate = true;
    return tex;
  }
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#FFE2A8');
  grad.addColorStop(1, '#FFB547');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#3A2A1A';
  g.fillRect(29, 0, 6, 64); // vertical mullion
  g.fillRect(0, 29, 64, 6); // horizontal mullion
  g.strokeStyle = '#3A2A1A';
  g.lineWidth = 8;
  g.strokeRect(0, 0, 64, 64); // frame edge
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function windowGlowMaterial(color: string, intensity: number): THREE.MeshLambertMaterial {
  const t = paneTexture();
  return new THREE.MeshLambertMaterial({ color, map: t, emissive: color, emissiveMap: t, emissiveIntensity: intensity * WINDOW_EMISSIVE_SCALE });
}
