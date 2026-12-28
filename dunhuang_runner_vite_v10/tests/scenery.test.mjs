import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ParallaxScenery } from '../src/scenery.js';

function scenery() {
  const instance = new ParallaxScenery({ group: new THREE.Group(), loader: {}, maxAnisotropy: 1 });
  for (const key of ['moonClouds','caveLeft','templesRight','bannerGate','lanternLeft','lanternRight','railLeft','railRight','mistBank','cloudRibbon','rocksLeft','rocksRight']) {
    const texture = new THREE.Texture();
    texture.image = { width: 128, height: 128 };
    instance.textures[key] = texture;
  }
  return instance;
}

test('composite panorama stays single while only bridge props recycle', () => {
  const instance = scenery();
  instance.create();
  assert.equal(instance.layers.length, 20);
  assert.equal(instance.recycled.length, 20);
  assert.ok(instance.layers.every(layer => layer.userData.type === 'recycle'));
});
