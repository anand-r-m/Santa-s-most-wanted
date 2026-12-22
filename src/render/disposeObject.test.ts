import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { disposeObject } from './renderer';
import { EventBus } from '../core/events';

describe('disposeObject (scene exit leak sweep)', () => {
  it('disposes lights (shadow maps) and skeletons (bone textures) as well as geometry and materials', () => {
    const root = new THREE.Group();
    const light = new THREE.DirectionalLight();
    const lightSpy = vi.spyOn(light, 'dispose');
    const geo = new THREE.BoxGeometry();
    const geoSpy = vi.spyOn(geo, 'dispose');
    const bone = new THREE.Bone();
    const skinned = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
    skinned.add(bone);
    skinned.bind(new THREE.Skeleton([bone]));
    const skelSpy = vi.spyOn(skinned.skeleton, 'dispose');
    root.add(light, skinned);
    disposeObject(root);
    expect(lightSpy).toHaveBeenCalled();
    expect(skelSpy).toHaveBeenCalled();
    expect(geoSpy).toHaveBeenCalled();
  });

  it('EventBus.total counts every live handler (debug leak line)', () => {
    const bus = new EventBus();
    const off = bus.on('dawn:tick', () => {});
    bus.on('player:moved', () => {});
    expect(bus.total()).toBe(2);
    off();
    expect(bus.total()).toBe(1);
  });
});
