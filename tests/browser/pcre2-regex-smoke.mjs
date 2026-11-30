import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
const root=resolve(process.env.TRYPANE_SITE_ROOT||'.'),prefix='/nested/pcre2/';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname,file=resolve(root,path.slice(prefix.length));
  if(req.method!=='GET'||!path.startsWith(prefix)||!file.startsWith(root+sep)){res.writeHead(404).end();return;}
  try{res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(await readFile(file));}
  catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
try{
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();page.setDefaultTimeout(30000);
  const workers=new Set(),errors=[],requests=[];let created=0;
  page.on('worker',w=>{created++;workers.add(w);w.on('close',()=>workers.delete(w));});
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  const origin=`http://127.0.0.1:${server.address().port}`;
  await page.goto(origin+prefix+'demo/pcre2-regex.html');
  assert.equal(created,0);assert(!requests.some(u=>u.includes('/_pcre2/')),'Lazy runtime');
  const pattern=page.getByLabel('PCRE2 pattern'),text=page.getByLabel('Test text'),mode=page.getByLabel('Operation');
  const run=page.getByRole('button',{name:'Run',exact:true}),status=page.getByRole('status'),result=page.locator('.try-pane__result');
  const execute=async(expression,input,operation='first',label='1 match.')=>{
    await pattern.fill(expression);await text.fill(input);await mode.selectOption(operation);await run.click();
    await status.getByText(label,{exact:true}).waitFor();
    return result.locator('pre').count().then(async n=>n?JSON.parse(await result.textContent()):undefined);
  };
  const start=Date.now();const first=await execute('(?<word>\\p{L}+)','😀 café 東京','all','2 matches.');const firstMs=Date.now()-start;
  assert.deepEqual(first.matches.map(m=>m.index),[3,8]);assert.deepEqual(first.matches[0].named,[{name:'word',value:'café'}]);assert.deepEqual(first.groupNumbers,[1]);
  assert.deepEqual((await execute('(a)?(b)','b')).matches[0].groups,[null,'b']);
  await execute('z','a','first','No match.');
  await execute('(?<name>a)','','validate','Pattern is valid.');
  await pattern.fill('(');await run.click();await status.getByText(/PCRE2 compile error/).waitFor();
  assert.deepEqual((await execute('(?=a)|a','a','all','2 matches.')).matches.map(m=>m.text),['','a']);
  const reset=await execute('a\\Kb','ab');assert.equal(reset.matches[0].index,1);assert.equal(reset.matches[0].text,'b');
  const cap=await execute('a','a'.repeat(101),'all','Showing the first 100 matches.');assert.equal(cap.matches.length,100);assert.equal(cap.truncated,true);
  await execute('(a)'.repeat(129),'','validate','Use at most 128 capture groups.');
  await execute('(*NO_START_OPT)(*NO_AUTO_POSSESS)(a+)+$','a'.repeat(1000)+'!','first','The PCRE2 engine reached a resource limit. Try a simpler pattern.');
  const repeatStart=Date.now();await execute('ready','ready');const repeatMs=Date.now()-repeatStart;
  assert.equal(created,1,'Worker survives compile and engine-limit results');
  await execute('(?=(.{100}))'.repeat(100),'a'.repeat(1000),'all','The result exceeds its size limit; narrow the pattern or input.');
  await execute('(?='+'('.repeat(128)+'a{1000}'+')'.repeat(128)+')','a'.repeat(10000),'all','The match timed out. Try shorter text.');
  await execute('recovered','recovered');assert.equal(created,2,'Outer deadline disposes the stressed native operation');
  await page.reload();
  let release,requested;const held=new Promise(r=>release=r),loading=new Promise(r=>requested=r);
  const block=async route=>{requested();await held;try{await route.abort();}catch(e){assert.match(e.message,/Route is already handled|Target.*closed/);}};
  await context.route('**/_pcre2/10.49.3/dist/pcre2.js',block);
  await run.click();let timer;try{await Promise.race([loading,new Promise((_,reject)=>timer=setTimeout(()=>reject(new Error('No runtime request')),10000))]);}finally{clearTimeout(timer);}
  await page.getByRole('button',{name:'Cancel',exact:true}).click();await status.getByText('Cancelled',{exact:true}).waitFor();
  assert.equal(await pattern.inputValue(),'(?<word>\\p{L}+)');release();await context.unroute('**/_pcre2/10.49.3/dist/pcre2.js',block);
  const fail=route=>route.abort();await context.route('**/_pcre2/10.49.3/dist/pcre2.js',fail);
  await run.click();await status.getByText('Run failed. The Regex runner could not load. Try again.',{exact:true}).waitFor();
  await context.unroute('**/_pcre2/10.49.3/dist/pcre2.js',fail);await execute('ok','ok');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);assert(requests.every(u=>u.startsWith(origin)),'Local-only runtime and data');
  await page.close();for(let i=0;i<50&&workers.size;i++)await new Promise(r=>setTimeout(r,50));assert.equal(workers.size,0);
  const report={browser:browser.version(),viewport:'390x844',package:'pcre2-wasm@10.49.3',firstMs,repeatMs,note:'Observed demo interactions; cold-cache transfer and total memory are not established.',checks:['lazy loading','UTF-16 captures','optional/named groups','validation','empty matches','PCRE2 \\K','100-match cap','capture cap','engine limit and recovery','result byte budget','host timeout and recovery','warm reuse','cancel during load','load failure recovery','page-close cleanup','nested local assets','mobile layout']};
  await writeFile('dist/pcre2-regex-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
}finally{await browser.close();await new Promise(r=>server.close(r));}
