import * as THREE from 'three';
import type { RenderConfig } from '../core/settings';

export type ResizeFn = (w: number, h: number) => void;

/** Owns the WebGLRenderer + canvas sizing. Post-processing is layered on top by render/post.ts. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  width = 1;
  height = 1;
  private resolutionScale = 1;
  private listeners = new Set<ResizeFn>();

  constructor(container: HTMLElement, readonly cfg: RenderConfig) {
    // No canvas MSAA: every scene renders into the composer's own targets, only a full-screen quad reaches the canvas (~40 MB saved on an iPhone).
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // One tone-mapping approach for every scene: Khronos Neutral (colours below ~0.8 untouched, soft cap on highlights, so snow / lamps never clip to flat white or orange).
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.canvas = this.renderer.domElement;
    this.canvas.id = 'game-canvas';
    container.appendChild(this.canvas);
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Extra resolution multiplier (render/adaptiveDpr.ts). */
  setResolutionScale(k: number): void {
    this.resolutionScale = k;
    this.resize();
  }

  get dpr(): number {
    const full = Math.min(window.devicePixelRatio || 1, this.cfg.maxDpr, Math.sqrt(this.cfg.maxPixels / (window.innerWidth * window.innerHeight || 1)));
    // Never blurrier than 0.65 of a CSS pixel: a plain 1× monitor has little to give away.
    return Math.max(Math.min(full, 0.65), full * this.resolutionScale);
  }

  onResize(fn: ResizeFn): () => void {
    this.listeners.add(fn);
    fn(this.width, this.height);
    return () => this.listeners.delete(fn);
  }

  resize(): void {
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    for (const fn of this.listeners) fn(this.width, this.height);
  }
}

/** Dispose every geometry/material/texture under an object. Call on scene exit. */
export function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    // Shadow-casting lights own a shadow-map render target; skinned meshes own a bone texture.
    if ((o as THREE.Light).isLight) (o as THREE.Light).dispose();
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    for (const mm of Array.isArray(mat) ? mat : [mat]) {
      for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose();
      mm.dispose();
    }
  });
}
