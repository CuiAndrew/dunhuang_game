import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
import {PauseReasons,frameTiming} from '../src/runtime.js';
const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
// Evaluate the actual production functions at the rendering boundary. This tests
// control flow, not Three.js draw output (covered by the optional full e2e suite).
function context(names,extra={}){
 const elements={};const $=id=>elements[id]??={textContent:'',innerHTML:'',disabled:false,classList:{toggle(){},add(){},remove(){}}};
 const c={console,performance,Math,Set,Promise,setTimeout,clearTimeout,$,PauseReasons,frameTiming,
 running:true,paused:false,gameOver:false,manuallyPaused:false,autoPaused:false,SHOT:false,loaded:true,starting:false,
 gap:9,stumble:0,pauseReasons:new PauseReasons(),time:4,renderDirty:false,lastTime:1000,speed:16,score:0,combo:0,distance:0,coins:0,dashCooldown:0,
 profile:{runs:0,tutorialSeen:true},gameEl:$('game'),tutorial:{active:false,hide(){},setSuspended(){}},
 audio:{unlock:async()=>true,pauseMusic(){},resumeMusic(){},pauseAll:async()=>{},resumeAll:async()=>true,startMusic(){},sfx(){}},
 flash(){},buffer:{take(){}},showMessage(){},vibrate(){},cameraImpulse:{kick(){}},saveProfile(){},updateHUD(){},syncSettingButtons(){},
 updatePerfHUD(){},qualityChoice:{forced:false},governor:{tier:'high',update(){return null}},
 requestAnimationFrame(){},render(){},update(){},...extra};
 let declarations='';
 for(const name of names){const re=new RegExp('^  (?:async )?function '+name+'\\(', 'm');const m=re.exec(source);if(!m)continue;const end=source.indexOf('\n  }',m.index);declarations+=source.slice(m.index,end+4)+'\n'}
 vm.createContext(c);vm.runInContext(declarations,c);return c;
}
test('manual resume cannot override an orientation blocker',()=>{const c=context(['syncPause','togglePause']);c.pauseReasons.set('orientation',true);c.togglePause(false);assert.equal(c.paused,true)});
test('background wake cannot clear a manual pause',()=>{const c=context(['syncPause','togglePause']);c.togglePause(true);c.togglePause(true,{automatic:true,reason:'background'});c.togglePause(false,{automatic:true,reason:'background'});assert.equal(c.paused,true)});
test('pause suspends all audio, not just music gain',()=>{let calls=0;const c=context(['syncPause','togglePause']);c.audio.pauseAll=async()=>{calls++};c.togglePause(true);assert.equal(calls,1)});
test('tutorial cannot farm score from dash',()=>{const c=context(['dash']);c.tutorial.active=true;c.dash();assert.equal(c.score,0)});
test('dash has a real cooldown',()=>{const c=context(['dash']);c.dash();const first=c.score;c.dash();assert.equal(first,800);assert.equal(c.score,first);assert.ok(c.dashCooldown>0)});
test('blocked frame does not advance world time',()=>{const c=context(['update'],{paused:true});c.update(.02);assert.equal(c.time,4)});
test('FPS governor receives uncapped wall-time',()=>{const samples=[];const c=context(['frame'],{governor:{tier:'high',update(dt){samples.push(dt);return null}},lastTime:1000});c.frame(1200);assert.equal(samples[0],.2)});
test('paused frame does not redraw an unchanged scene',()=>{let renders=0;const c=context(['frame'],{paused:true,renderDirty:false,render(){renders++}});c.frame(1020);assert.equal(renders,0)});
test('second failure notification cannot save coins twice',()=>{let saves=0;const c=context(['endGame'],{running:false,gameOver:true,shieldActive:false,coins:4,saveProfile(){saves++}});c.endGame();assert.equal(saves,0)});
test('a collision consumes one heart and lets the run continue',()=>{let ended=0,updates=0;const c=context(['takeHit'],{lives:3,shieldActive:false,endGame(){ended++},updateHUD(){updates++}});c.takeHit();assert.equal(c.lives,2);assert.equal(c.combo,0);assert.equal(ended,0);assert.equal(updates,1)});
test('the last heart ends the run',()=>{let ended=0;const c=context(['takeHit'],{lives:1,shieldActive:false,endGame(){ended++}});c.takeHit();assert.equal(c.lives,0);assert.equal(ended,1)});
test('shield absorbs a collision without consuming a heart',()=>{let ended=0,updates=0;const c=context(['takeHit'],{lives:3,shieldActive:true,endGame(){ended++},updateHUD(){updates++}});c.takeHit();assert.equal(c.lives,3);assert.equal(c.shieldActive,false);assert.equal(ended,0);assert.equal(updates,1)});

import {crossesPlayer,sameLaneAtContact,canEvade} from '../src/runtime.js';
import {COMPOSITION} from '../src/composition.js';
import * as THREE from 'three';

function contactScenario(){
 const entities=[];
 const c=context(['updateEntities','takeHit','hitSafe'],{
  THREE, COMPOSITION, crossesPlayer,sameLaneAtContact,canEvade,entities,
  PLAYER_Z:4.6,playerState:'run',player:{position:{x:0,y:COMPOSITION.player.y}},
  lives:3,shieldActive:false,magnetActive:false,magnetTimer:0,burst(){},
  destroyEntity(e){entities.splice(entities.indexOf(e),1)}
 });
 c.spawn=(kind,x=0,z=4.2)=>entities.push({
   position:{x,y:1,z},userData:{kind,baseW:1,baseH:1,baseY:1,phase:0},
   scale:new THREE.Vector3(),material:{}
 });
 return c;
}

test('magnet pulls an adjacent coin into contact only once',()=>{
 const c=contactScenario();
 c.spawn('magnet');c.updateEntities(.05);
 assert.equal(c.magnetTimer,5.5);
 c.spawn('coin',2.65,-10);
 for(let i=0;i<30;i++) c.updateEntities(.05);
 assert.equal(c.entities.length,0);assert.equal(c.coins,1);assert.equal(c.score,120);
});

test('lotus awards its bonus and a missed coin awards nothing',()=>{
 const c=contactScenario();
 c.spawn('lotus');c.spawn('coin',-2.65);c.updateEntities(.05);
 assert.equal(c.score,1600);assert.equal(c.combo,3);assert.equal(c.coins,0);
});

test('shield blocks once, then a low gate requires a slide',()=>{
 const c=contactScenario();
 c.spawn('shield');c.updateEntities(.05);
 c.spawn('crate');c.updateEntities(.05);
 assert.equal(c.shieldActive,false);assert.equal(c.lives,3);
 c.spawn('gate');c.updateEntities(.05);
 assert.equal(c.lives,2);
 c.playerState='slide';c.spawn('gate');c.updateEntities(.05);
 assert.equal(c.lives,2);assert.equal(c.score,260);
});

test('pause drops pending jumps and half-complete swipes',()=>{
 let count=0;
 const c=context(['syncPause','togglePause'],{touchStart:{id:1},buffer:{take(){count++}}});
 c.togglePause(true);
 assert.equal(c.touchStart,null);
 assert.equal(count,1);
});

test('auto-low scales WebGL only when still slow and never overrides manual mode',()=>{
 for(const [forced,fps,expected] of [[false,23,.8],[true,15,1],[false,44,1]]){
   let ratio=1,composerRatio=1;
   const c=context(['frame'],{qualityTier:'low',governor:{tier:'low',forced,update:()=>({fps,changed:false})},
     renderer:{getPixelRatio:()=>ratio,setPixelRatio:x=>ratio=x},composer:{setPixelRatio:x=>composerRatio=x}
   });
   c.frame(1050);
   assert.equal(ratio,expected);
   assert.equal(composerRatio,expected);
 }
});
