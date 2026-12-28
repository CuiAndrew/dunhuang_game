import test from 'node:test';import assert from 'node:assert/strict';import {AudioManager} from '../src/audio.js';
function setup({reject=false}={}){
 const param=()=>({value:0,setValueAtTime(v){this.value=v},cancelScheduledValues(){},linearRampToValueAtTime(v){this.value=v},exponentialRampToValueAtTime(v){this.value=v}});
 const node=()=>({gain:param(),frequency:param(),connect(){},disconnect(){},start(){},stop(){this.onended?.()},onended:null});
 class Context{constructor(){this.state='suspended';this.currentTime=0;this.destination=node()}createGain(){return node()}createOscillator(){return node()}createBiquadFilter(){return node()}async resume(){if(reject)throw Error('audio denied');this.state='running'}async suspend(){this.state='suspended'}async close(){this.state='closed'}}
 Object.defineProperty(globalThis,'window',{configurable:true,value:{AudioContext:Context}});
 return new AudioManager({music:true,sfx:true,vibration:false});
}
test('blocked AudioContext is nonfatal',async()=>{const a=setup({reject:true});assert.equal(await a.unlock(),false)});
test('music scheduler is stopped by pause',async t=>{t.mock.timers.enable(['setInterval']);const a=setup();await a.unlock();a.startMusic();assert.ok(a.musicTimer);a.pauseMusic();assert.equal(a.musicTimer,null)});
test('settings cannot restart music while paused',async t=>{t.mock.timers.enable(['setInterval']);const a=setup();await a.unlock();a.startMusic();a.pauseMusic();a.applySettings({music:true,sfx:false});assert.equal(a.musicTimer,null)});
test('resume restores gain after pausing',async t=>{t.mock.timers.enable(['setInterval']);const a=setup();await a.unlock();a.startMusic();a.pauseMusic();a.resumeMusic();assert.ok(a.musicTimer);assert.ok(a.musicGain.gain.value>0);a.stopMusic()});
test('all audio can suspend and resume without losing settings',async t=>{t.mock.timers.enable(['setInterval']);const a=setup();await a.unlock();a.startMusic();assert.equal(typeof a.pauseAll,'function');await a.pauseAll();assert.equal(a.ctx.state,'suspended');assert.equal(a.musicTimer,null);await a.resumeAll();assert.equal(a.ctx.state,'running');assert.equal(a.settings.music,true);a.stopMusic()});
test('unsupported Web Audio returns false',async()=>{Object.defineProperty(globalThis,'window',{configurable:true,value:{}});const a=new AudioManager({music:true,sfx:true});assert.equal(await a.unlock(),false)});
