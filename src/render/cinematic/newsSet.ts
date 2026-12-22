/** Intro beat 1: a G.A.S.T. press studio. A spokesperson behind a podium, a big logo screen, cold rim light. The ticker / LIVE tag are DOM (ui/introOverlay.ts). */
import * as THREE from 'three';
import type { AssetRegistry } from '../../core/assets/registry';
import type { CinematicConfig } from '../../systems/cinematic';
import type { BeatSet } from '../../scenes/cinematic/CinematicScene';
import { canvasTexture, fitText, hex, TYPEWRITER } from '../procedural/b_text';
import { basic, fitTo, lambert, plane, slab } from './kit';

const YELLOW = 0xf5d90a;

function logoScreen(): THREE.Material {
  const tex = canvasTexture('intro-news-screen', 1024, 460, (c, w, h) => {
    c.fillStyle = '#1E2A55';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2E3F78';
    for (let x = -h; x < w; x += 90) {
      c.beginPath();
      c.moveTo(x, h);
      c.lineTo(x + 40, h);
      c.lineTo(x + 40 + h, 0);
      c.lineTo(x + h, 0);
      c.closePath();
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = hex(YELLOW);
    fitText(c, 'G.A.S.T.', w - 200, 230);
    c.fillText('G.A.S.T.', w / 2, h * 0.45);
    c.fillStyle = '#E8F0FF';
    fitText(c, 'GLOBAL ANTI-SANTA TASKFORCE', w - 160, 44, TYPEWRITER);
    c.fillText('GLOBAL ANTI-SANTA TASKFORCE', w / 2, h * 0.84);
  });
  return tex ? new THREE.MeshBasicMaterial({ map: tex, fog: false }) : basic(0x2e3f78);
}

function plaque(text: string): THREE.Material {
  const tex = canvasTexture('intro-news-plaque', 256, 128, (c, w, h) => {
    c.fillStyle = hex(YELLOW);
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#23202B';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitText(c, text, w - 30, 64);
    c.fillText(text, w / 2, h / 2);
  });
  return tex ? new THREE.MeshBasicMaterial({ map: tex, fog: false }) : basic(YELLOW);
}

export function buildNewsSet(assets: AssetRegistry, cfg: CinematicConfig): BeatSet {
  const P = cfg.params;
  const g = new THREE.Group();
  g.name = 'intro-news';
  g.add(new THREE.HemisphereLight(0xbfd0ff, 0x1e2a55, 1.0));
  const key = new THREE.DirectionalLight(0xfff1d6, 1.5);
  key.position.set(2, 4, 6);
  const rim = new THREE.PointLight(0x9ff3ff, 40, 14, 2);
  rim.position.set(-3.2, 2.6, -1);
  g.add(key, rim);

  const floor = plane(30, 30, lambert('#23202B'), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  g.add(floor, slab(16, 6.5, 0.3, lambert('#1E2A55'), 0, 0, -4.4), plane(8, 3.6, logoScreen(), 0, 2.7, -4.2));
  // Light bars either side of the screen.
  for (const x of [-4.6, 4.6]) g.add(slab(0.25, 3.8, 0.2, basic(0x9ff3ff), x, 0.8, -4.2));
  // The podium + plaque.
  g.add(slab(P.podiumWidth ?? 1.7, 1.05, 0.7, lambert('#5B6272'), 0, 0, 0), plane(1.1, 0.5, plaque(cfg.text.plaque ?? 'G.A.S.T.'), 0, 0.5, 0.355));
  g.add(slab((P.podiumWidth ?? 1.7) + 0.2, 0.06, 0.8, lambert('#343946'), 0, 1.05, 0));

  const agent = assets.create('tax_agent');
  fitTo(agent.root, { height: P.agentHeight ?? 1.8 });
  agent.root.position.set(0, 0, -0.65);
  agent.play('idle');
  g.add(agent.root);

  return {
    group: g,
    background: new THREE.Color('#0F1630'),
    bloom: 0.35,
    update: (_l, _k, dt) => agent.update(dt),
  };
}
