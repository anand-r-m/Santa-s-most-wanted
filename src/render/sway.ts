/**
 * Palm crowns that sway in the vertex shader: the crown is one mesh whose vertices know which way they swing, so any
 * number of palms is one instanced draw call and costs no per-frame matrix work.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bakeGeometry } from './mergeStatic';

const FROND_ANGLE = 0.05, CROWN_ANGLE = 0.012;
const time = { value: 0 };
let material: THREE.MeshLambertMaterial | null = null;

/** Game time, so the palms stand still while the game is paused. */
export function tickSway(t: number): void {
  time.value = t;
}

function swayMaterial(): THREE.MeshLambertMaterial {
  if (material) return material;
  material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  material.name = 'sway';
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uSway = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSway;\nattribute vec4 swing;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed += swing.xyz * sin(uSway * 1.2 + swing.w) * ${FROND_ANGLE.toFixed(3)};
transformed.xy += vec2(-position.y, position.x) * sin(uSway * 0.6) * ${CROWN_ANGLE.toFixed(3)};`);
  };
  return material;
}

/** Merges a crown (origin = where it joins the trunk). `fronds` rock about their own x axis, each with its own phase. */
export function swayCrown(crown: THREE.Object3D, fronds: readonly THREE.Object3D[]): THREE.Mesh {
  crown.updateMatrixWorld(true);
  const inv = crown.matrixWorld.clone().invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), axis = new THREE.Vector3();
  const geos: THREE.BufferGeometry[] = [];
  crown.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = bakeGeometry(m, m4.multiplyMatrices(inv, m.matrixWorld), (m.material as THREE.MeshLambertMaterial).color);
    const f = fronds.indexOf(m.parent!), pos = g.getAttribute('position');
    const swing = new Float32Array(pos.count * 4);
    if (f >= 0) {
      axis.set(1, 0, 0).applyQuaternion(fronds[f]!.quaternion);
      for (let i = 0; i < pos.count; i++) {
        // A small turn about the axis moves a point by angle × (axis × point).
        v.fromBufferAttribute(pos, i).sub(fronds[f]!.position);
        v.crossVectors(axis, v).toArray(swing, i * 4);
        swing[i * 4 + 3] = f * 1.1;
      }
    }
    g.setAttribute('swing', new THREE.BufferAttribute(swing, 4));
    geos.push(g);
  });
  const out = new THREE.Mesh(mergeGeometries(geos, false), swayMaterial());
  out.name = 'crown';
  out.position.copy(crown.position);
  out.castShadow = out.receiveShadow = true;
  return out;
}
