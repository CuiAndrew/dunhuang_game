import test from 'node:test';
import assert from 'node:assert/strict';
// No graphics mocks: test the pure rules that the actual game loop consumes.
let r={};try{r=await import('../src/runtime.js')}catch{}
function api(key){assert.equal(typeof r[key],'function',`${key} must exist`);return r[key]}
test('pause reasons cannot resume through another blocker',()=>{const P=api('PauseReasons'),p=new P();p.set('manual',true);p.set('background',true);p.set('background',false);assert.equal(p.paused,true);p.set('manual',false);assert.equal(p.paused,false)});
test('orientation and focus are independent',()=>{const P=api('PauseReasons'),p=new P();p.set('orientation',true);p.set('background',true);p.set('orientation',false);assert.deepEqual(p.reasons,['background'])});
test('repeated blockers are idempotent',()=>{const P=api('PauseReasons'),p=new P();p.set('manual',true);p.set('manual',true);assert.deepEqual(p.reasons,['manual'])});
test('reset keeps environmental blockers',()=>{const P=api('PauseReasons'),p=new P();p.set('manual',true);p.set('orientation',true);p.clearManual();assert.deepEqual(p.reasons,['orientation'])});
test('normal frame has equal wall and simulation time',()=>{const f=api('frameTiming')(1000,1016);assert.equal(f.wall,.016);assert.equal(f.simulation,.016)});
test('slow frame is NOT disguised in FPS measurement',()=>{const f=api('frameTiming')(1000,1200);assert.equal(f.wall,.2);assert.equal(f.simulation,.05)});
test('invalid frame deltas are ignored',()=>{const f=api('frameTiming')(1000,900);assert.equal(f.wall,0);assert.equal(f.simulation,0)});
test('contact detects a crossing even when low FPS skips it',()=>{const f=api('crossesPlayer');assert.equal(f(2,8,4.6),true);assert.equal(f(1,3,4.6),false);assert.equal(f(7,9,4.6),false)});
test('evading depends on actual jump height',()=>{const f=api('canEvade');assert.equal(f('rubble','jump',.03),false);assert.equal(f('rubble','jump',1.4),true);assert.equal(f('gate','slide',0),true);assert.equal(f('gate','jump',3),false)});
test('hit testing uses player position, not queued destination lane',()=>{const f=api('sameLaneAtContact');assert.equal(f(0,3.62),false);assert.equal(f(3.5,3.62),true)});
test('coin line avoids obstacles and powerups across its full depth',()=>{
 const objects=[{position:{z:-75},userData:{lane:0}},{position:{z:-89},userData:{lane:1}}];
 assert.equal(r.clearLane(0,-61,-86,objects),2);
 objects.push({position:{z:-62},userData:{lane:2}});
 assert.equal(r.clearLane(0,-61,-86,objects),null);
 assert.equal(r.clearLane(0,-40,-50,objects),0);
});
test('chase recovers between hits and ends when hearts run out',()=>{
 assert.ok(r.chaseGap(2,4,1,true)>r.chaseGap(2,4,1,false));
 assert.equal(r.chaseGap(2,4,60,false),6);
 assert.equal(r.chaseGap(0,3,1,true),0);
});
test('dash is temporary and impact slows the runner',()=>{
 const pace=r.stepSpeed(100,0,0);
 assert.ok(r.stepSpeed(100,8,0)>pace);
 assert.equal(r.stepSpeed(100,6,0),pace);
 assert.ok(r.stepSpeed(100,0,1)<pace);
 assert.equal(r.stepSpeed(1e6,0,0),21);
});
test('jump clears ground hazards, slide clears only gates',()=>{
 for(const kind of ['crate','rubble','brazier']){
  assert.ok(r.canEvade(kind,'jump',1.5));
  assert.ok(!r.canEvade(kind,'slide'));
 }
 assert.ok(r.canEvade('gate','slide'));
 assert.ok(!r.canEvade('gate','jump',3));
});
