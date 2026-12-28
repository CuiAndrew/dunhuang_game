import test from 'node:test';import assert from 'node:assert/strict';
let api={};try{api=await import('../src/bootstrap.js')}catch{}
function doc() {
  const nodes = {};
  return { nodes, getElementById(id) {
    return nodes[id] ??= { hidden:false,style:{},textContent:'',setAttribute(){},
      classList:{add(){},remove(){},toggle(){}} };
  }};
}
async function run(opts){assert.equal(typeof api.bootApplication,'function');return api.bootApplication(opts)}
test('ready flag is set only after afterReady finishes',async()=>{const d=doc();let called=false;const app=await run({documentRef:d,initialize:async p=>{p({progress:.5,text:'half'});return {ok:true}},afterReady:async()=>{assert.notEqual(globalThis.__GAME_READY__,true);called=true}});assert.equal(called,true);assert.equal(app.ok,true);assert.equal(globalThis.__GAME_READY__,true);assert.equal(d.nodes.loadingScreen.hidden,true)});
test('asset failure replaces indefinite loading with retry',async()=>{const d=doc();await run({documentRef:d,initialize:async()=>{throw Error('missing character.png')}});assert.equal(globalThis.__GAME_READY__,false);assert.match(d.nodes.loadingLabel.textContent,/character/);assert.equal(d.nodes.retryLoad.hidden,false);assert.equal(d.nodes.loadingScreen.hidden,false)});
test('stalled boot times out without reporting ready',async()=>{const d=doc();await run({documentRef:d,timeoutMs:10,initialize:()=>new Promise(()=>{})});assert.equal(globalThis.__GAME_READY__,false);assert.match(d.nodes.loadingLabel.textContent,/超时/)});
test('late success cannot clear timeout screen',async()=>{const d=doc();let done;await run({documentRef:d,timeoutMs:10,initialize:()=>new Promise(r=>done=r)});done({});await new Promise(r=>setTimeout(r,5));assert.equal(globalThis.__GAME_READY__,false);assert.equal(d.nodes.loadingScreen.hidden,false)});
test('progress never moves backward or exceeds 100%',async()=>{const d=doc();await run({documentRef:d,initialize:async p=>{p({progress:.8});const a=d.nodes.loadingBar.style.width;p({progress:.2});assert.equal(d.nodes.loadingBar.style.width,a);p({progress:9});assert.ok(parseFloat(d.nodes.loadingBar.style.width)<=100);return {}}});assert.equal(d.nodes.loadingBar.style.width,'100%')});
