import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {guardianBounds,createBeast,placeGuardian} from '../src/beast.js';

test('guardian stays in the foreground strip clear of the runner and dash control',()=>{
  for(const lane of [-1,0,1]) for(const gap of [1,2,3,4.6,6]){
    for(const phase of [0,Math.PI/2]){
      const b=guardianBounds(gap,lane,phase);
      assert.ok(b.top>.855 && b.bottom<=1);
      assert.ok(b.x-b.width/2>0 && b.x+b.width/2<.82);
    }
  }
});
test('guardian scales with the chase and disappears when clear',()=>{
  const camera=new THREE.PerspectiveCamera(42,9/16,.1,320);
  const beast=createBeast(new THREE.Texture());
  placeGuardian(beast,camera,6,0,0,.05);
  const far=beast.scale.x;
  placeGuardian(beast,camera,2,0,0,.05);
  assert.ok(beast.visible && beast.scale.x>far);
  placeGuardian(beast,camera,9,0,0,.05);
  assert.equal(beast.visible,false);
});
