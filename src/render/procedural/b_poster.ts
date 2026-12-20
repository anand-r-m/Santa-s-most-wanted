import * as THREE from 'three';
import { PAL, box, cyl, ball, group, mat, pStr } from './kit';
import { canvasTexture, fitText, hex, TYPEWRITER } from './b_text';
import type { Factory } from '../../core/assets/registry';

function drawPoster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = hex(PAL.paper);
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = hex(PAL.ink);
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = hex(PAL.ink);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitText(ctx, 'WANTED', w - 60, 84);
  ctx.fillText('WANTED', w / 2, 70);
  // portrait
  ctx.fillStyle = hex(PAL.snowShadow);
  ctx.fillRect(50, 120, w - 100, 190);
  ctx.strokeRect(50, 120, w - 100, 190);
  const cx = w / 2;
  ctx.fillStyle = hex(PAL.beard);
  ctx.beginPath(); ctx.arc(cx, 235, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hex(PAL.skin);
  ctx.beginPath(); ctx.arc(cx, 215, 36, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hex(PAL.santaRed);
  ctx.beginPath(); ctx.moveTo(cx - 44, 195); ctx.lineTo(cx, 128); ctx.lineTo(cx + 44, 195); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hex(PAL.beard);
  ctx.fillRect(cx - 48, 190, 96, 14);
  ctx.beginPath(); ctx.arc(cx, 128, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hex(PAL.ink);
  ctx.fillRect(cx - 18, 208, 8, 8);
  ctx.fillRect(cx + 10, 208, 8, 8);
  ctx.fillStyle = hex(PAL.santaRed);
  ctx.beginPath(); ctx.arc(cx, 222, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hex(PAL.ink);
  fitText(ctx, '2.1 BILLION COUNTS', w - 50, 30);
  ctx.fillText('2.1 BILLION COUNTS', w / 2, 345);
  fitText(ctx, 'OF TRESPASSING', w - 50, 30);
  ctx.fillText('OF TRESPASSING', w / 2, 378);
  ctx.fillStyle = hex(PAL.santaRed);
  fitText(ctx, 'REWARD: 1M COOKIES', w - 40, 32);
  ctx.fillText('REWARD: 1M COOKIES', w / 2, 430);
  ctx.fillStyle = hex(PAL.santaRed);
  ctx.beginPath(); ctx.arc(cx, 28, 9, 0, Math.PI * 2); ctx.fill();
  ctx.font = `20px ${TYPEWRITER}`;
}

let posterMat: THREE.Material | null = null;
function posterMaterial(): THREE.Material {
  if (posterMat) return posterMat;
  const tex = canvasTexture('wantedPoster', 384, 512, drawPoster);
  posterMat = tex ? new THREE.MeshLambertMaterial({ map: tex }) : mat(PAL.paper);
  return posterMat;
}

export const wantedPoster: Factory = (p) => {
  const kind = pStr(p, 'kind', 'wall');
  const root = group('wantedPoster');
  const edge = mat(PAL.kraft);
  const face = posterMaterial();
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.02), [edge, edge, edge, edge, face, edge]);
  paper.castShadow = true;
  const baseY = kind === 'post' ? 0.9 : 0;
  paper.position.set(0, baseY + 0.4, kind === 'post' ? 0.07 : 0.01);
  root.add(paper);
  root.add(ball(0.03, mat(PAL.santaRed), 0, baseY + 0.76, paper.position.z + 0.02, 0));
  if (kind === 'post') {
    root.add(cyl(0.05, 0.06, 1.8, mat(PAL.wood), 6));
    root.add(box(0.7, 0.06, 0.06, mat(PAL.woodDark), 0, 1.75, 0.02));
  }
  return root;
};
