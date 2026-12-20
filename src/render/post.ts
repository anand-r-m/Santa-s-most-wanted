import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { View } from './renderer';

/**
 * Post pipeline: RenderPass → UnrealBloomPass (high threshold ⇒ only emissives bloom) → OutputPass.
 * Pixel filter: the composer renders at 1/scale resolution into its own buffer, then a nearest-neighbour
 * blit upscales it to the canvas. The DOM UI is never affected.
 */
export class Post {
  readonly composer: EffectComposer;
  private renderPass: RenderPass;
  private bloom: UnrealBloomPass;
  private blit: FullScreenQuad;
  private blitMat: THREE.ShaderMaterial;
  private pixel = false;
  private offResize: () => void;
  bloomEnabled = true;

  constructor(readonly view: View, private pixelScale: number, bloom: { strength: number; radius: number; threshold: number }) {
    const r = view.renderer;
    this.composer = new EffectComposer(r);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.Camera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), bloom.strength, bloom.radius, bloom.threshold);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // Raw copy shader: OutputPass already converted to sRGB, so no colour-space chunk here.
    this.blitMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }',
      depthTest: false,
      depthWrite: false,
    });
    this.blit = new FullScreenQuad(this.blitMat);
    this.offResize = view.onResize(() => this.resize());
  }

  get pixelFilter(): boolean {
    return this.pixel;
  }

  setPixelFilter(on: boolean): void {
    this.pixel = on;
    this.resize();
  }

  setPixelScale(scale: number): void {
    this.pixelScale = Math.max(1, scale);
    this.resize();
  }

  private resize(): void {
    const { width: w, height: h } = this.view;
    if (this.pixel) {
      this.composer.setPixelRatio(1);
      this.composer.setSize(Math.max(1, Math.floor(w / this.pixelScale)), Math.max(1, Math.floor(h / this.pixelScale)));
      this.composer.renderToScreen = false;
      for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
        rt.texture.minFilter = THREE.NearestFilter;
        rt.texture.magFilter = THREE.NearestFilter;
      }
    } else {
      this.composer.setPixelRatio(this.view.dpr);
      this.composer.setSize(w, h);
      this.composer.renderToScreen = true;
    }
  }

  render(scene: THREE.Scene, camera: THREE.Camera, dt: number): void {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.bloom.enabled = this.bloomEnabled;
    this.composer.render(dt);
    if (this.pixel) {
      const r = this.view.renderer;
      r.setRenderTarget(null);
      this.blitMat.uniforms.tDiffuse!.value = this.composer.readBuffer.texture;
      this.blit.render(r);
    }
  }

  dispose(): void {
    this.offResize();
    this.composer.dispose();
    this.bloom.dispose();
    this.blit.dispose();
    this.blitMat.dispose();
  }
}
