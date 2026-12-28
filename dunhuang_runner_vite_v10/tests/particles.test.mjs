import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {FootstepFX} from '../src/effects.js';

test('footsteps and pickups share one bounded render batch across restarts',()=>{
  class Effects extends FootstepFX { makeTexture(){return new THREE.Texture();} }
  const group=new THREE.Group(), fx=new Effects(group), pos=new THREE.Vector3();
  const geometry=fx.points.geometry;
  for(let i=0;i<200;i++){fx.burst(pos,0xffdd99);fx.land(pos);}
  fx.update(.016);
  assert.equal(group.children.length,1);
  assert.equal(geometry.drawRange.count,96);
  fx.update(1);
  assert.equal(geometry.drawRange.count,0);
  fx.emit(pos);
  fx.update(.016);
  assert.equal(geometry.drawRange.count,5);
  fx.clear();
  assert.equal(fx.points.geometry,geometry);
  assert.equal(geometry.drawRange.count,0);
});
