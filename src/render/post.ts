import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { View } from './renderer';

/**
 * Post pipeline: RenderPass → UnrealBloomPass (high threshold ⇒ only emissives bloom) → OutputPass.
 */
export class Post {
  readonly composer: EffectComposer;
  private renderPass: RenderPass;
  private bloom: UnrealBloomPass;
  private offResize: () => void;
  bloomEnabled = true;
  private cheapBloom = false;
  /** Triangles the scene itself drew last frame (without the post-processing quads). */
  sceneTriangles = 0;
  /** Strength from settings (restore with setBloomStrength(post.baseBloomStrength)). */
  readonly baseBloomStrength: number;

  constructor(readonly view: View, bloom: { strength: number; radius: number; threshold: number }) {
    const r = view.renderer;
    this.baseBloomStrength = bloom.strength;
    this.composer = new EffectComposer(r);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.Camera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), bloom.strength, bloom.radius, bloom.threshold);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.offResize = view.onResize(() => this.resize());
  }

  setBloomStrength(s: number): void {
    this.bloom.strength = s;
  }

  /** Slow device: the glow is computed at half the size (it is blurry anyway). */
  setCheapBloom(on: boolean): void {
    if (on === this.cheapBloom) return;
    this.cheapBloom = on;
    this.resize();
  }

  private resize(): void {
    this.composer.setPixelRatio(this.view.dpr);
    this.composer.setSize(this.view.width, this.view.height);
    if (this.cheapBloom) this.bloom.setSize((this.view.width * this.view.dpr) / 2, (this.view.height * this.view.dpr) / 2);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, dt: number): void {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.bloom.enabled = this.bloomEnabled;
    // Count the whole frame, not just the composer's last full-screen quad (which always reads "1 call, 0 tris").
    const info = this.view.renderer.info;
    info.autoReset = false;
    info.reset();
    this.sceneTriangles = 0;
    scene.onAfterRender = () => { this.sceneTriangles = Math.max(this.sceneTriangles, info.render.triangles); };
    this.composer.render(dt);
  }

  dispose(): void {
    this.offResize();
    this.composer.dispose();
    this.bloom.dispose();
  }
}
