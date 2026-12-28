/** Optional full browser smoke test. Requires npm dependencies, Chromium and WebGL2.
 * Unlike browser_ui.py this opens the actual Vite app and loads the real Three.js renderer.
 * Set BROWSER_PATH to use a system Chrome installation.
 */
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const port=Number(process.env.SMOKE_PORT||4190);
const result={scope:'Full Vite + Three.js browser smoke',status:'running',checks:[],errors:[]};
const pass=name=>{result.checks.push(name);console.log(`PASS ${name}`);};
let server,browser;
await mkdir('reports',{recursive:true});
try{
  server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}});await server.listen();
  browser=await chromium.launch({headless:!process.env.HEADED,...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{})});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',error=>result.errors.push(error.stack||error.message));
  page.on('response',response=>{
    const url=response.url();
    if(response.status()>=400&&!url.endsWith('/favicon.ico'))result.errors.push(`${response.status()} ${url}`);
  });
  page.on('console',message=>{
    const text=message.text();
    if(message.type()==='error'&&!text.startsWith('Failed to load resource:'))result.errors.push(text);
  });
  await page.goto(`http://127.0.0.1:${port}/?quality=low&perf=1&qualityPanel=1`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__GAME_READY__===true||!!window.__GAME_ERROR__,null,{timeout:50000});
  const error=await page.evaluate(()=>window.__GAME_ERROR__);
  if(error)throw new Error(`${error}${result.errors.length?`\n${result.errors.join('\n')}`:''}`);
  await page.locator('#startButton').click();
  await page.waitForFunction(()=>window.__APP__?.status().tutorialActive);
  pass('desktop can enter real game and tutorial');
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(()=>window.__APP__.status().tutorialStep===1);
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>window.__APP__.status().tutorialStep===2);
  await page.waitForFunction(()=>window.__APP__.status().playerState==='run');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>window.__APP__.status().tutorialStep===3);
  await page.locator('.tutorial-card button').click();
  await page.waitForFunction(()=>!window.__APP__.status().tutorialActive&&window.__APP__.status().score>0);
  pass('actual keyboard tutorial completes and scoring begins');
  await page.keyboard.press('KeyP');
  const frozen=await page.evaluate(()=>window.__APP__.status().time);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>window.__APP__.status().time),frozen);
  pass('manual pause freezes simulation time');
  await page.locator('[data-tier="medium"]').click();
  assert.equal(await page.evaluate(()=>window.__APP__.quality()),'medium');
  assert.equal(await page.evaluate(()=>window.__APP__.status().time),frozen);
  pass('quality changes in-place without restarting run');
  await page.locator('#resumeButton').click();
  await page.waitForFunction(t=>window.__APP__.status().time>t,frozen);
  pass('resume restarts simulation');
  await page.keyboard.press('KeyP');
  await page.locator('#restartFromPause').click();
  await page.waitForFunction(()=>window.__APP__.status().time<1&&!window.__APP__.status().paused);
  pass('restart resets the running session without repeated teaching');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__GAME_READY__===true||!!window.__GAME_ERROR__,null,{timeout:50000});
  assert.equal(await page.evaluate(()=>window.__APP__?.profile().tutorialSeen),true);
  pass('tutorial completion survives real-origin reload');
  const shotPage=await browser.newPage({viewport:{width:900,height:1600},deviceScaleFactor:1});
  shotPage.on('pageerror',error=>result.errors.push(error.stack||error.message));
  shotPage.on('response',response=>{
    const url=response.url();
    if(response.status()>=400&&!url.endsWith('/favicon.ico'))result.errors.push(`${response.status()} ${url}`);
  });
  shotPage.on('console',message=>{
    const text=message.text();
    if(message.type()==='error'&&!text.startsWith('Failed to load resource:'))result.errors.push(text);
  });
  await shotPage.goto(`http://127.0.0.1:${port}/?shot=1&scene=hero`,{waitUntil:'domcontentloaded'});
  await shotPage.waitForFunction(()=>window.__GAME_READY__===true||!!window.__GAME_ERROR__,null,{timeout:50000});
  const shotError=await shotPage.evaluate(()=>window.__GAME_ERROR__);
  if(shotError)throw new Error(`Hero shot startup failed: ${shotError}`);
  await shotPage.evaluate(()=>document.fonts.ready);
  assert.equal(await shotPage.evaluate(()=>window.__APP__?.status().version),'0.10.0');
  const hudArtwork=await shotPage.locator('.stat-art, .combo-art').evaluateAll(images=>images.map(image=>({complete:image.complete,width:image.naturalWidth})));
  assert.equal(hudArtwork.length,4,'score, distance, coin and combo HUD art should all be present');
  assert.ok(hudArtwork.every(image=>image.complete&&image.width>0),'HUD art should load before screenshot capture');
  await mkdir('screenshots',{recursive:true});
  await shotPage.locator('.game').screenshot({path:'screenshots/art1-hero.png'});
  pass('real Three.js hero scene renders at 900×1600');
  await shotPage.close();
  assert.deepEqual(result.errors,[]);
  result.status='passed';
}catch(error){result.status='failed';result.error=String(error?.stack||error);process.exitCode=1;console.error(error);}
finally{await browser?.close();await server?.close();await writeFile('reports/art1-browser.json',JSON.stringify(result,null,2));}
