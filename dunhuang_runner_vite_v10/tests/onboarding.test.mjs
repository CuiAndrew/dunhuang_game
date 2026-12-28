import test from 'node:test';import assert from 'node:assert/strict';
import {TutorialController} from '../src/onboarding.js';
// Node has no DOM: only DOM plumbing is substituted; transition logic stays real.
function setup(){
 const make=()=>({className:'',textContent:'',innerHTML:'',classList:{add(){},remove(){},toggle(){}},append(){},setAttribute(){},remove(){},querySelector(s){this.nodes??={};return this.nodes[s]??=make()}});
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:make}});
 let done=0,clock=0,nextId=0;const timers=new Map();
 const schedule=(callback,delay)=>{const id=++nextId;timers.set(id,{callback,at:clock+delay});return id};
 const cancel=id=>timers.delete(id);
 const advance=ms=>{const end=clock+ms;while(true){const due=[...timers].filter(([,timer])=>timer.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;timers.delete(due[0]);clock=due[1].at;due[1].callback()}clock=end};
 const tutorial=new TutorialController({root:make(),onDone:()=>done++,schedule,cancel});return {tutorial,advance,get done(){return done}};
}
test('default browser timers are called with the global receiver',()=>{
 setup();const originalSchedule=globalThis.setTimeout,originalCancel=globalThis.clearTimeout;
 globalThis.setTimeout=function(){assert.equal(this,globalThis);return 1};
 globalThis.clearTimeout=function(){assert.equal(this,globalThis)};
 try{const tutorial=new TutorialController({root:{append(){}}});tutorial.show();tutorial.satisfy('lane');tutorial.hide()}
 finally{globalThis.setTimeout=originalSchedule;globalThis.clearTimeout=originalCancel}
});
test('repeated valid gestures advance only one teaching step',()=>{const a=setup();a.tutorial.show();a.tutorial.satisfy('lane');a.tutorial.satisfy('lane');a.tutorial.satisfy('lane');a.advance(179);assert.equal(a.tutorial.step,0);a.advance(1);assert.equal(a.tutorial.step,1)});
test('hiding cancels delayed advancement',()=>{const a=setup();a.tutorial.show();a.tutorial.satisfy('lane');a.tutorial.hide();a.tutorial.show();a.advance(180);assert.equal(a.tutorial.step,0)});
test('next button cancels pending gesture callback',()=>{const a=setup();a.tutorial.show();a.tutorial.satisfy('lane');a.tutorial.next();a.advance(180);assert.equal(a.tutorial.step,1)});
test('wrong gesture never advances',()=>{const a=setup();a.tutorial.show();a.tutorial.satisfy('slide');a.advance(180);assert.equal(a.tutorial.step,0)});
test('completion happens once',()=>{const a=setup();a.tutorial.show();for(let i=0;i<8;i++)a.tutorial.next();assert.equal(a.done,1);assert.equal(a.tutorial.active,false)});
test('paused tutorial ignores gestures',()=>{const a=setup();a.tutorial.show();assert.equal(typeof a.tutorial.setSuspended,'function');a.tutorial.setSuspended(true);a.tutorial.satisfy('lane');a.tutorial.next();a.advance(180);assert.equal(a.tutorial.step,0)});
