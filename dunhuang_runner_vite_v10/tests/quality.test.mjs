import test from 'node:test';import assert from 'node:assert/strict';
import {PerformanceGovernor,resolveInitialQuality,qualityFromTier} from '../src/quality.js';
function windows(g,n,fps){let p;for(let w=0;w<n;w++)for(let i=0;i<fps;i++)p=g.update(1/fps)||p;return p}
test('three low FPS windows downgrade once',()=>{const g=new PerformanceGovernor({initialTier:'high'});windows(g,3,30);assert.equal(g.tier,'medium')});
test('manual quality is never downgraded',()=>{const g=new PerformanceGovernor({initialTier:'high',forced:true});windows(g,20,20);assert.equal(g.tier,'high')});
test('invalid elapsed times do not poison governor',()=>{const g=new PerformanceGovernor();g.update(NaN);g.update(-1);g.update(Infinity);windows(g,2,60);assert.ok(Number.isFinite(g.fps));assert.equal(g.tier,'medium')});
test('cooldown prevents rapid second downgrade',()=>{const g=new PerformanceGovernor({initialTier:'high'});windows(g,4,25);assert.equal(g.tier,'medium');windows(g,3,25);assert.equal(g.tier,'medium')});
test('quality never auto-upgrades mid-run',()=>{const g=new PerformanceGovernor({initialTier:'low'});windows(g,10,60);assert.equal(g.tier,'low')});
test('fallback quality exists',()=>{assert.equal(qualityFromTier('bad').label,'Medium')});
test('missing memory API does not classify capable desktop as weak',()=>{Object.defineProperties(globalThis,{navigator:{configurable:true,value:{hardwareConcurrency:8}},screen:{configurable:true,value:{width:1440,height:900}},location:{configurable:true,value:{search:''}},matchMedia:{configurable:true,value:()=>({matches:false})}});assert.notEqual(resolveInitialQuality().tier,'low')});
test('severe sustained frame drops bypass medium bloom, forced quality is preserved',()=>{
 const auto=new PerformanceGovernor({initialTier:'high'});
 const locked=new PerformanceGovernor({initialTier:'high',forced:true});
 windows(auto,2,15);windows(locked,2,15);
 assert.equal(auto.tier,'low');
 assert.equal(locked.tier,'high');
});
