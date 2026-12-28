// Real rendering only: this script never substitutes the reference artwork for the game.
// Run npm run dev in another terminal first.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const scene=process.argv[2]||'hero';
if(!['hero','jump','slide','powerup'].includes(scene))throw new Error('scene must be hero, jump, slide or powerup');
const url=new URL(process.env.GAME_URL||'http://127.0.0.1:4173/');
url.search='';url.searchParams.set('shot','1');url.searchParams.set('scene',scene);
await mkdir('screenshots',{recursive:true});
const evidence={url:String(url),scene,status:'running',pageErrors:[],failedResources:[],size:[900,1600]};
let browser;
try{
  browser=await chromium.launch({headless:!process.env.HEADED,...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{})});
  const page=await browser.newPage({viewport:{width:900,height:1600},deviceScaleFactor:1});
  page.on('pageerror',error=>evidence.pageErrors.push(error.message));
  page.on('response',response=>{if(response.status()>=400)evidence.failedResources.push(`${response.status()} ${response.url()}`);});
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForFunction(()=>window.__GAME_READY__===true||!!window.__GAME_ERROR__,null,{timeout:50000});
  const error=await page.evaluate(()=>window.__GAME_ERROR__);
  if(error)throw new Error(error);
  await page.evaluate(()=>document.fonts.ready);
  const ready=await page.evaluate(()=>window.__APP__?.status());
  if(!ready||ready.version!=='0.10.0')throw new Error('Expected the v10 runtime; check GAME_URL and the running server.');
  if(evidence.pageErrors.length||evidence.failedResources.length)throw new Error('Page errors or missing assets; refusing to mark screenshot as verified.');
  await page.locator('.game').screenshot({path:`screenshots/${scene}.png`});
  evidence.status='passed';evidence.runtime=ready;
  console.log(`Saved real rendered screenshots/${scene}.png`);
}catch(error){
  evidence.status='failed';evidence.error=String(error?.stack||error);process.exitCode=1;console.error(error.message);
}finally{
  await browser?.close();
  await writeFile(`screenshots/${scene}.json`,JSON.stringify(evidence,null,2));
}
