import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProfile, saveProfile } from '../src/storage.js';
function store(raw) {
  let value=raw;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>value,setItem:(k,v)=>{value=v}}});
  return ()=>value;
}
test('new profiles use safe defaults',()=>{store(null);const p=loadProfile();assert.equal(p.bestScore,0);assert.equal(p.settings.music,true)});
test('old records are kept',()=>{store(JSON.stringify({bestScore:876,bestDistance:312,tutorialSeen:true,settings:{music:false}}));const p=loadProfile();assert.equal(p.bestScore,876);assert.equal(p.settings.music,false);assert.equal(p.settings.sfx,true)});
test('negative and non-finite counters are sanitized',()=>{store('{"bestScore":-3,"totalCoins":"1000","runs":null,"bestDistance":1e999}');const p=loadProfile();for(const k of ['bestScore','bestDistance','totalCoins','runs'])assert.equal(p[k],0,k)});
test('string settings do not become booleans accidentally',()=>{store('{"settings":{"music":"false","sfx":0},"tutorialSeen":"true"}');const p=loadProfile();assert.equal(p.settings.music,true);assert.equal(p.settings.sfx,true);assert.equal(p.tutorialSeen,false)});
test('corrupt JSON is recoverable',()=>{store('{bad');assert.equal(loadProfile().bestScore,0)});
test('null JSON is recoverable',()=>{store('null');assert.equal(loadProfile().bestScore,0)});
test('profile defaults are not shared',()=>{store(null);const a=loadProfile();a.settings.music=false;assert.equal(loadProfile().settings.music,true)});
test('storage denial is nonfatal',()=>{Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('denied')}});assert.equal(loadProfile().bestScore,0);assert.equal(saveProfile({}),false)});
test('saving uses compatible key and JSON',()=>{const read=store(null);assert.equal(saveProfile({bestScore:25}),true);assert.equal(JSON.parse(read()).bestScore,25)});
