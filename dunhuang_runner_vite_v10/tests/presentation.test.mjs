import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,statSync} from 'node:fs';import vm from 'node:vm';
import { COMPOSITION } from '../src/composition.js';
const animation=readFileSync(new URL('../src/animation.js',import.meta.url),'utf8');
const playerfx=readFileSync(new URL('../src/playerfx.js',import.meta.url),'utf8');
function sequence(){const code=animation.slice(animation.indexOf('export class SpriteSequence'),animation.indexOf('export class RibbonTrail')).replace('export class','class');return vm.runInNewContext(code+'\nSpriteSequence')}
test('reset reapplies the first real texture',()=>{const S=sequence(),frames=[{},{}],m={map:null};const s=new S(frames);s.setFrame(1,m);s.reset(m);assert.equal(m.map,frames[0])});
test('zero delta update fixes a stale material mapping',()=>{const S=sequence(),frames=[{},{}],m={map:null};const s=new S(frames);s.update(0,m);assert.equal(m.map,frames[0])});
test('running sequence loops without exceeding frame count',()=>{const S=sequence(),frames=[{},{}],m={map:null};const s=new S(frames,10);s.update(.31,m);assert.equal(s.frame,1);assert.equal(m.map,frames[1])});
// ShaderMaterial injects a color attribute when vertexColors is enabled. This
// source contract catches the duplicate declaration without requiring a GPU.
test('silk shader does not redeclare the injected vertex color attribute',()=>{assert.doesNotMatch(animation,/attribute\s+vec3\s+color\s*;/)});
test('shield smoothstep edges are defined in increasing order',()=>{for(const match of playerfx.matchAll(/smoothstep\(([\d.]+),\s*([\d.]+),/g)){assert.ok(+match[1]<+match[2],match[0])}});
test('live road stays wide enough to support all three running lanes',()=>{
  assert.ok(COMPOSITION.road.width > Math.abs(COMPOSITION.player.width));
  assert.ok(COMPOSITION.road.width/2 > 3.62 + COMPOSITION.player.width/2);
});
test('Dunhuang backdrop is a real opaque replacement asset',()=>{
  assert.match(COMPOSITION.background.source,/hero_scene\.png$/);
  const asset=statSync(new URL(`../public${COMPOSITION.background.source.slice(1)}`,import.meta.url));
  assert.ok(asset.size>200_000);
});
