import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const url=process.env.GAME_URL || 'http://127.0.0.1:4173/';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
const errors=[];
await mkdir('screenshots',{recursive:true});
try {
 for(const mobile of [false,true]){
  const size=mobile?{width:390,height:844}:{width:1280,height:800};
  const page=await browser.newPage({viewport:size,hasTouch:mobile,isMobile:mobile});
  const state=()=>page.evaluate(()=>window.__APP__.status());
  const shot=name=>page.screenshot({path:'screenshots/'+(mobile?'phone':'desktop')+'-'+name+'.png'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.location().url+" "+m.text())});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.goto(url);
  await page.waitForFunction(()=>window.__GAME_READY__===true||window.__GAME_ERROR__);
  assert.equal(await page.evaluate(()=>window.__GAME_READY__),true,errors.join());
  await page.waitForTimeout(450);
  await shot('menu');
  const press=selector=>mobile?page.tap(selector):page.click(selector);
  await press('#startButton');
  const session=await page.context().newCDPSession(page);
  async function gesture(key,dx,dy){
    if(!mobile)return page.keyboard.press(key);
    for(const [type,touchPoints] of [['touchStart',[{x:190,y:510}]],['touchMove',[{x:190+dx,y:510+dy}]],['touchEnd',[]]]){
      await session.send('Input.dispatchTouchEvent',{type,touchPoints});
    }
  }
  const waitStep=n=>page.waitForFunction(n=>window.__APP__.status().tutorialStep===n,n);
  await gesture('ArrowLeft',-90,0);await waitStep(1);
  assert.equal((await state()).lane,0);
  await gesture('ArrowUp',0,-90);await waitStep(2);
  await page.waitForFunction(()=>window.__APP__.status().playerState==='run');
  await gesture('ArrowDown',0,90);await waitStep(3);
  await gesture('ArrowRight',90,0);
  await press('.tutorial-card button');
  await page.waitForFunction(()=>window.__APP__.status().coins>=1);
  await shot('run');
  // Capture warnings on the deliberate-hit pass. Screenshot time must not
  // consume the reaction window during the separate jump check.
  await page.waitForFunction(()=>document.querySelector('#cue').textContent.includes('跳跃') || window.__APP__.status().lives<3);
  await shot('warning');
  console.log(size,await state());
  await press('#pauseButton');
  const paused=await state();assert.ok(paused.paused);
  await page.waitForTimeout(300);assert.equal((await state()).time,paused.time);
  await shot('pause');
  assert.ok(await page.locator('#restartFromPause').evaluate(button=>
    getComputedStyle(button,'::before').backgroundImage.includes('rgb(21, 69, 70)')));
  for (const selector of ['#resumeButton','#restartFromPause','#musicToggle','#sfxToggle','#vibrationToggle']){
    assert.ok(await page.locator(selector).evaluate(button=>{
      const rect=button.getBoundingClientRect();
      return document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)===button;
    }), selector);
  }
  await press('#musicToggle');
  await press('#musicToggle');
  await press('#resumeButton');
  await page.waitForFunction(()=>window.__APP__.status().lives===2);
  await gesture('ArrowRight',90,0);
  await page.waitForFunction(()=>window.__APP__.status().shieldActive);
  await shot('edge');
  await press('#actionButton');
  assert.ok((await state()).dashCooldown>0);
  await press('#pauseButton');
  await press('#restartFromPause');
  const fresh=await state();
  assert.equal(fresh.lives,3);assert.equal(fresh.gap,9);assert.equal(fresh.shieldActive,false);
  assert.equal(fresh.dashCooldown,0);
  {
    // Stay on course for the first jump, then deliberately run into three hazards.
    await page.waitForFunction(()=>window.__APP__.status().nextHazard?.eta<.54);
    await gesture('Space',0,-90);
    await page.waitForFunction(()=>window.__APP__.status().distance>39);
    assert.equal((await state()).lives,3);
    await page.waitForFunction(()=>{
      const s=window.__APP__.status();
      if(s.gameOver)return true;
      const diff=s.nextHazard?.lane-s.lane;
      if(diff) window.dispatchEvent(new KeyboardEvent('keydown',{code:diff>0?'ArrowRight':'ArrowLeft'}));
      return false;
    },null,{timeout:90000});
    assert.equal((await state()).gap,0);
    await page.locator('#resultModal').waitFor({state:"visible"});
    await shot("result");
    assert.ok(await page.locator('#resultStats div').evaluateAll(rows=>rows.every(row=>
      row.scrollWidth<=row.clientWidth+1 && row.scrollHeight<=row.clientHeight+1)));
    assert.equal(await page.locator('#resultScore').textContent(),Math.floor((await state()).score).toLocaleString('en-US'));
    const bank=await page.evaluate(()=>window.__APP__.profile().totalCoins);
    assert.equal(bank,(await state()).coins);
    assert.equal(await page.locator('#resultCoins').textContent(),String(bank));
    if (mobile) {
      await press('#returnButton');
      await press('#startButton');
    } else await press('#restartButton');
    assert.equal((await state()).lives,3);
    assert.equal(await page.evaluate(()=>window.__APP__.profile().totalCoins),bank);
    console.log("Jump, pursuit, results, bank and restart passed");
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
} finally {console.log(errors);await browser.close()}
