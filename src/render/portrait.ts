/**
 * Dialogue portraits: the head of a role's 3D model rendered once into a small canvas (no extra art).
 * Uses the game's own WebGL renderer with a throw-away scene and a render target, then copies the pixels.
 * Cached per (model, mood); the mood only tilts / turns the head.
 */
import * as THREE from 'three';
import type { AssetRegistry } from '../core/assets/registry';
import type { Mood } from '../systems/dialogue';

/** Camera turn (rad) and roll per mood, so the faces read differently. */
const MOOD_POSE: Record<Mood, { yaw: number; roll: number }> = {
  neutral: { yaw: 0.35, roll: 0 },
  scared: { yaw: -0.15, roll: -0.12 },
  sleepy: { yaw: 0.45, roll: 0.22 },
  angry: { yaw: 0.1, roll: 0.06 },
  happy: { yaw: 0.35, roll: -0.08 },
  smug: { yaw: 0.6, roll: 0.1 },
};

/** The top fraction of the model's height that counts as "the head" (hats and hair included). */
const HEAD_FRACTION = 0.34;

export class Portraits {
  private cache = new Map<string, HTMLCanvasElement>();

  constructor(private renderer: THREE.WebGLRenderer, private assets: AssetRegistry, private size = 192) {}

  /** A canvas for the portrait (a fresh clone each call, so each dialogue can own its element). */
  get(modelId: string, mood: Mood = 'neutral'): HTMLCanvasElement {
    const key = `${modelId}:${mood}`;
    let c = this.cache.get(key);
    if (!c) {
      c = this.render(modelId, mood);
      this.cache.set(key, c);
    }
    const copy = document.createElement('canvas');
    copy.width = c.width;
    copy.height = c.height;
    copy.getContext('2d')!.drawImage(c, 0, 0);
    return copy;
  }

  private render(modelId: string, mood: Mood): HTMLCanvasElement {
    const size = this.size, r = this.renderer;
    const out = document.createElement('canvas');
    out.width = out.height = size;
    const scene = new THREE.Scene();
    const inst = this.assets.create(modelId);
    inst.blend({ idle: 1 });
    inst.update(0);
    scene.add(inst.root);
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const key = new THREE.DirectionalLight(0xfff1dd, 2.2);
    key.position.set(-1.5, 2.5, 3);
    scene.add(key);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inst.root);
    if (box.isEmpty()) return out;
    const height = box.max.y - box.min.y;
    const headH = height * HEAD_FRACTION;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    const cy = box.max.y - headH * 0.5;
    const half = headH * 0.62;
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 50);
    const pose = MOOD_POSE[mood];
    cam.position.set(cx + Math.sin(pose.yaw) * 6, cy + 0.25, cz + Math.cos(pose.yaw) * 6);
    cam.lookAt(cx, cy, cz);
    cam.rotateZ(pose.roll);

    const rt = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace });
    const prevTarget = r.getRenderTarget();
    const prevColor = new THREE.Color();
    r.getClearColor(prevColor);
    const prevAlpha = r.getClearAlpha();
    const prevAuto = r.info.autoReset;
    try {
      r.info.autoReset = false;
      r.setRenderTarget(rt);
      r.setClearColor(0x000000, 0);
      r.clear();
      r.render(scene, cam);
      const px = new Uint8Array(size * size * 4);
      r.readRenderTargetPixels(rt, 0, 0, size, size, px);
      const img = new ImageData(size, size);
      for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      out.getContext('2d')!.putImageData(img, 0, 0);
    } finally {
      r.info.autoReset = prevAuto;
      r.setRenderTarget(prevTarget);
      r.setClearColor(prevColor, prevAlpha);
      rt.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry?.dispose?.();
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
      });
    }
    return out;
  }
}
