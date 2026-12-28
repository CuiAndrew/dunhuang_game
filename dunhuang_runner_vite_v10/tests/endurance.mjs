import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
const duration=Number(process.env.RUN_SECONDS||60);
const errors=[];
try {
 for(const mobile of [false,true]){
  const page=await browser.newPage({
    viewport:mobile?{width:390,height:844}:{width:1280,height:800},
    isMobile:mobile,hasTouch:mobile
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.addInitScript(()=>{
    localStorage.setItem('dunhuang_runner_profile_v1',JSON.stringify({tutorialSeen:true}));
    let seed=882;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  });
  await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
  await page.waitForFunction(()=>window.__GAME_READY__===true);
  await page.locator('#startButton').click();
  const state=()=>page.evaluate(()=>window.__APP__.status());
  if(mobile){
    const session=await page.context().newCDPSession(page);
    for(const [type,touchPoints] of [['touchStart',[{x:190,y:510}]],['touchMove',[{x:260,y:510}]]]){
      await session.send('Input.dispatchTouchEvent',{type,touchPoints});
    }
    await page.waitForTimeout(100);
    const before=(await state()).lane;
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    console.log({beforeRelease:before,afterRelease:(await state()).lane});
    if(!process.env.BASELINE)assert.equal(before,2);
  }else{
    // Anchor timing to the actual jump, not page load or button dispatch.
    const jumpTime=await page.evaluate(()=>{
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));
      const start=window.__APP__.status();
      if(start.playerState!=='jump') throw Error('Jump failed');
      return start.time;
    });
    await page.waitForFunction(t=>{
      if(window.__APP__.status().time-t<.6)return false;
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowDown'}));
      return true;
    },jumpTime);
    await page.waitForFunction(t=>window.__APP__.status().time-t>=.8,jumpTime);
    const action=(await state()).playerState;
    console.log({landingAction:action});
    if(!process.env.BASELINE)assert.equal(action,'slide');
  }
  await page.keyboard.press('KeyP');
  await page.locator('#restartFromPause').click();
  page.setDefaultTimeout(180000);
  await page.evaluate(({mobile,duration})=>{
    const app=window.__APP__, frames=[],actions={jump:0,slide:0,lane:0};
    let last=performance.now(),peak=0;
    const start=last;
    function drive(now){
      const s=app.status();
      frames.push(now-last);last=now;
      peak=Math.max(peak,s.entityCount);
      const h=s.nextHazard;
      if(s.gameOver||s.time>=duration){
        const sorted=frames.slice(3).sort((a,b)=>a-b);
        window.runStats={mobile,seconds:s.time,meters:Math.floor(s.distance),lives:s.lives,coins:s.coins,actions,peak,
          fps:+(frames.length*1000/(now-start)).toFixed(1),p95:Math.round(sorted[Math.floor(.95*sorted.length)]),quality:s.quality};
        app.pause();return;
      }
      function input(code,dx,dy){
        if(!mobile)return window.dispatchEvent(new KeyboardEvent('keydown',{code}));
        const stage=document.querySelector('#stage');
        for(const [type,x,y] of [['pointerdown',180,480],['pointermove',180+dx,480+dy],['pointerup',180+dx,480+dy]]){
          stage.dispatchEvent(new PointerEvent(type,{pointerId:1,pointerType:'touch',isPrimary:true,bubbles:true,clientX:x,clientY:y}));
        }
      }
      if(h && h.eta<1.25 && h.lane!==s.lane){
        const d=Math.sign(h.lane-s.lane);
        input(d>0?'ArrowRight':'ArrowLeft',d*85,0);actions.lane++;
      }else if(h && h.eta<.37 && s.playerState==='run'){
        const slide=h.kind==='gate';
        input(slide?'ArrowDown':'ArrowUp',0,slide?80:-80);
        actions[slide?'slide':'jump']++;
      }
      requestAnimationFrame(drive);
    }
    requestAnimationFrame(drive);
  },{mobile,duration});
  await page.waitForFunction(()=>!!window.runStats);
  const stats=await page.evaluate(()=>window.runStats);
  console.log(JSON.stringify(stats));
  assert.ok(stats.seconds>=duration && stats.lives===3);
  assert.ok(stats.peak<50);
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
