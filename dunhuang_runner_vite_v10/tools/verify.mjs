import { readdir, readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const exists=async p=>access(p).then(()=>true,()=>false);
const walk=async dir=>(await Promise.all((await readdir(dir,{withFileTypes:true})).map(async d=>d.isDirectory()?walk(path.join(dir,d.name)):[path.join(dir,d.name)]))).flat();
const failures=[];
const sources=(await walk(path.join(root,'src'))).filter(p=>p.endsWith('.js'));
const tools=(await walk(path.join(root,'tools'))).filter(p=>/\.(?:m?js)$/.test(p));
const tests=(await readdir(path.join(root,'tests'))).filter(n=>n.endsWith('.mjs')).map(n=>path.join(root,'tests',n));
const scripts=[...sources,...tools,...tests,path.join(root,'vite.config.js')];
for(const file of scripts){
  const check=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  if(check.status!==0)failures.push(`${path.relative(root,file)}: ${check.stderr}`);
}
const pkg=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
const manifest=JSON.parse(await readFile(path.join(root,'public/asset_manifest.json'),'utf8'));
if(pkg.version!=='0.10.0'||manifest.version!=='10.0')failures.push('release version mismatch');
const html=await readFile(path.join(root,'index.html'),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
if(new Set(ids).size!==ids.length)failures.push('duplicate HTML IDs');
let content=html;
for(const file of sources){
  const text=await readFile(file,'utf8');content+='\n'+text;
  for(const m of text.matchAll(/(?:from\s*|import\s*\(\s*|import\s*)['"](\.[^'"]+)['"]/g)){
    if(!await exists(path.resolve(path.dirname(file),m[1])))failures.push(`missing module: ${m[1]} in ${path.basename(file)}`);
  }
}
for(const m of content.matchAll(/\$\(['"]([^'"]+)['"]\)/g))if(!ids.includes(m[1]))failures.push(`missing DOM id: ${m[1]}`);
const assets=new Set([...content.matchAll(/['"]\.\/(assets|reference)\/([^'"]+)['"]/g)].map(m=>`${m[1]}/${m[2]}`));
for(let i=0;i<8;i++)assets.add(`assets/art1/character/run/run_${String(i).padStart(2,'0')}.png`);
for(const asset of assets)if(!await exists(path.join(root,'public',asset)))failures.push(`missing asset: ${asset}`);
console.log(JSON.stringify({version:pkg.version,syntaxFiles:scripts.length,sourceFiles:sources.length,assetPaths:assets.size,uniqueHtmlIds:ids.length,failures},null,2));
if(failures.length)process.exitCode=1;
