import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WallFade, cameraDir, fadeable, occludes } from './interiorWallFade';
import { INTERIOR } from '../../systems/interiorData';

const dir = cameraDir(45, 40);
const fade = INTERIOR.walls.fade;

describe('wall fade', () => {
  it('the camera sits at +x +z above: dir points that way', () => {
    expect(dir.x).toBeGreaterThan(0);
    expect(dir.z).toBeGreaterThan(0);
    expect(dir.y).toBeGreaterThan(0);
    expect(Math.hypot(dir.x, dir.y, dir.z)).toBeCloseTo(1);
  });

  it('a knee-high wall one tile toward the camera hides Santa; beside him, far away or behind him it does not', () => {
    const wall = { x: 5, z: 5, height: 0.9 };
    // Santa's torso (0.5) directly behind the wall (toward -x -z of it).
    expect(occludes(wall, 4.6, 0.5, 4.6, dir, fade.pad)).toBe(true);
    // Far behind it: the ray climbs over the wall.
    expect(occludes(wall, 2, 0.5, 2, dir, fade.pad)).toBe(false);
    // Beside the wall, off the view line.
    expect(occludes(wall, 8, 0.5, 2, dir, fade.pad)).toBe(false);
    // In front of the wall (between it and the camera).
    expect(occludes(wall, 7, 0.5, 7, dir, fade.pad)).toBe(false);
  });

  it('fades the blocking tiles to alpha and restores them when Santa moves away', () => {
    const tiles = [{ x: 5, z: 5, height: 0.9 }, { x: 12, z: 5, height: 0.9 }];
    const f = new WallFade(tiles, fade, 45, 40);
    for (let i = 0; i < 120; i++) f.update(1 / 60, 4.6, 4.6);
    expect(f.alphas[0]).toBeCloseTo(fade.alpha, 2);
    expect(f.alphas[1]).toBe(1);
    for (let i = 0; i < 120; i++) f.update(1 / 60, 1, 1);
    expect(f.alphas[0]).toBe(1);
  });

  it('fadeable() adds the per-instance aFade to a Lambert material shader', () => {
    const m = fadeable(new THREE.MeshLambertMaterial());
    const sh = { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' } as unknown as THREE.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(sh, null as unknown as THREE.WebGLRenderer);
    expect(m.transparent).toBe(true);
    expect(sh.vertexShader).toContain('attribute float aFade');
    expect(sh.fragmentShader).toContain('diffuseColor.a *= vFade');
  });
});
