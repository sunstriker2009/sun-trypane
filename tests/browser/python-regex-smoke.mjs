import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
const root = resolve(process.env.TRYPANE_SITE_ROOT || '.');
const prefix = '/nested/python/';
const types = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm', '.json':'application/json', '.py':'text/plain', '.css':'text/css', '.zip':'application/zip' };
const server = createServer(async (req,res) => {
  const path = new URL(req.url,'http://localhost').pathname;
  const file = resolve(root,path.slice(prefix.length));
  if (req.method !== 'GET' || !path.startsWith(prefix) || !file.startsWith(root+sep)) {res.writeHead(404).end();return;}
  try {res.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream'}).end(await readFile(file));}
  catch {res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser = await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
try {
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();page.setDefaultTimeout(45000);
  const errors=[],requests=[],workers=new Set();let created=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push(r.url()));
  page.on('worker',w=>{created++;workers.add(w);w.on('close',()=>workers.delete(w));});
  const origin=`http://127.0.0.1:${server.address().port}`;
  const url=origin+prefix+'demo/python-regex.html';
  await page.goto(url);
  assert.equal(created,0,'Lazy runtime');assert(!requests.some(u=>u.includes('/_python/')));
  const pattern=page.getByLabel('Python pattern'),text=page.getByLabel('Test text'),mode=page.getByLabel('Operation');
  const run=page.getByRole('button',{name:'Run',exact:true}),status=page.getByRole('status'),result=page.locator('.try-pane__result');
  const execute=async(expression,input,operation='first',label='1 match.')=>{
    await pattern.fill(expression);await text.fill(input);await mode.selectOption(operation);await run.click();
    await status.getByText(label,{exact:true}).waitFor();
    if(label.includes('match')&&!label.startsWith('No')&&!label.startsWith('The'))return JSON.parse(await result.textContent());
  };
  const start=Date.now();
  const first=await execute('(?P<word>\\w+)','😀 café 東京','all','2 matches.');
  const firstMs=Date.now()-start;
  assert.equal(first.matches[0].index,3);assert.equal(first.matches[1].index,8);
  assert.deepEqual(first.groupNumbers,[1]);assert.deepEqual(first.matches[0].named,[{name:'word',value:'café'}]);
  const optional=await execute('(a)?(b)','b');assert.deepEqual(optional.matches[0].groups,[null,'b']);
  await execute('z+','abc','first','No match.');
  await execute('(?P<name>\\w+)','','validate','Pattern is valid.');
  await pattern.fill('(');await run.click();await status.getByText(/unterminated|missing/).waitFor();
  const empty=await execute('(?=a)|a','a','all','2 matches.');assert.deepEqual(empty.matches.map(m=>m.text),['','a']);
  const many=await execute('a','a'.repeat(101),'all','Showing the first 100 matches.');assert.equal(many.matches.length,100);assert.equal(many.truncated,true);
  await pattern.fill('(a)'.repeat(129));await mode.selectOption('validate');await run.click();
  await status.getByText('Use at most 128 capture groups.',{exact:true}).waitFor();
  await pattern.fill('(?='+'('.repeat(128)+'a{1000}'+')'.repeat(128)+')');await text.fill('a'.repeat(10000));await mode.selectOption('all');await run.click();
  await status.getByText('The result exceeds its size limit; narrow the pattern or input.',{exact:true}).waitFor();
  assert.equal(created,1,'Healthy worker reused across match, validation and invalid patterns');
  await execute('(a+)+$','a'.repeat(1000)+'!','first','The match timed out. Try shorter text.');
  await execute('ok','ok');assert.equal(created,2,'Deadline discards worker');
  await pattern.fill('(a+)+$');await text.fill('a'.repeat(1000)+'!');await run.click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();await status.getByText('Cancelled',{exact:true}).waitFor();
  assert.equal(await pattern.inputValue(),'(a+)+$');assert.equal(await text.inputValue(),'a'.repeat(1000)+'!');
  const repeatStart=Date.now();await execute('ready','ready');const repeatMs=Date.now()-repeatStart;assert.equal(created,3,'Cancel permits a fresh worker');
  await page.reload();
  let release;const held=new Promise(r=>release=r);let requested;
  const loading=new Promise(r=>requested=r);
  const block=async route=>{requested();await held;try {await route.abort();} catch(error) {assert.match(error.message,/Route is already handled|Target.*closed/);}};
  await context.route('**/_python/314.0.8/pyodide.mjs',block);
  await run.click();await Promise.race([loading,new Promise((_,reject)=>setTimeout(()=>reject(new Error('No runtime request observed')),10000))]);
  await page.getByRole('button',{name:'Cancel',exact:true}).click();await status.getByText('Cancelled',{exact:true}).waitFor();
  release();await context.unroute('**/_python/314.0.8/pyodide.mjs',block);
  const failLoad=route=>route.abort();
  await context.route('**/_python/314.0.8/pyodide.mjs',failLoad);
  await run.click();await status.getByText('Run failed. The Regex runner could not load. Try again.',{exact:true}).waitFor();
  await context.unroute('**/_python/314.0.8/pyodide.mjs',failLoad);
  await execute('ok','ok');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Mobile layout');
  assert.deepEqual(errors,[]);assert(requests.every(u=>u.startsWith(origin)), 'No runtime CDN or request uploads');
  await page.close();
  for(let i=0;i<50&&workers.size;i++)await new Promise(r=>setTimeout(r,50));assert.equal(workers.size,0,'Page close disposes worker');
  const report={browser:browser.version(),viewport:'390x844',pyodide:'314.0.8',cpython:'3.14.2',firstMs,repeatMs,note:'Observed full demo interactions; cache/network and total browser memory are not controlled measurements.',checks:['lazy loading','CPython named/optional captures','UTF-16 positions','first/all/empty matches','pattern validation','100-match cap','warm reuse','timeout/recovery','capture and result byte limits','load failure recovery','cancel during load and match','page close cleanup','nested local assets','mobile layout']};
  await writeFile('dist/python-regex-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
} finally {await browser.close();await new Promise(r=>server.close(r));}
