import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {prepareConsumer,sample,exerciseConsumer,run} from './consumer-candidate.mjs';
import {createProofServers} from '../prototype/browser-javascript/proof-server.mjs';
import {pythonProofServers} from '../prototype/browser-python/editable/proof-server.mjs';
const language=process.argv[2];assert(['javascript','csharp','python'].includes(language));
const scriptPath=language==='javascript'?'dist/prototype/browser-javascript/editable/editor.js':'consumer.js';
const candidate=await prepareConsumer(scriptPath);let browser,servers;
try {
 let url,frameUrl,runtimeIdentity;
 if(language==='javascript'){
  run('tar',['-xzf',resolve('dist/package/trypane-javascript-runtime-candidate.tar.gz'),'-C',candidate.root]);
  servers=await createProofServers(candidate.root,true);url=servers.app.origin+servers.prefix;frameUrl=servers.frameUrl;
 }else if(language==='python'){
  const runtime=join(candidate.root,'runtime');await mkdir(runtime);run('tar',['-xzf',resolve('dist/package/trypane-python-browser-runtime-candidate.tar.gz'),'-C',runtime]);
  servers=await pythonProofServers(candidate.host,runtime);url=servers.app.origin+servers.prefix;frameUrl=servers.frameUrl;
 }else{url='https://sunstriker2009.github.io/independent-consumer-acceptance/';frameUrl='https://trypane-csharp-runner.right-candy-6176.chatgpt.site/frame';}
 if(language!=='csharp'){
  const runtime=language==='javascript'?join(candidate.root,'runner'):join(candidate.root,'runtime');
  const expectations=join(candidate.root,'expected-runtime.json');await writeFile(expectations,JSON.stringify({libraryVersion:candidate.identity.version,protocol:language==='javascript'?'trypane-js-editable-v1':'trypane-python-v1',bundleId:language==='javascript'?'javascript-script':'python-browser-script'}));
  run(process.execPath,[join(candidate.host,'node_modules/sun-trypane/tools/runtime-manifest-cli.mjs'),'verify',runtime,expectations]);
  runtimeIdentity=JSON.parse(await readFile(join(runtime,'runtime-manifest.json'),'utf8'));
 }
 const choice={id:language+'-browser',language,mode:'browser',frameUrl,...sample(language,'browser')};
 await writeFile(join(candidate.host,'consumer-config.json'),JSON.stringify({runners:[{...choice,source:'',stdin:''}]}));
 browser=await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 if(language==='csharp')await context.route(url+'**',async route=>{
  const file=new URL(route.request().url()).pathname.slice(new URL(url).pathname.length)||'index.html';
  if(!['index.html','consumer.js','consumer.css','consumer-config.json'].includes(file))return route.abort();
  await route.fulfill({body:await readFile(join(candidate.host,file)),contentType:file.endsWith('.html')?'text/html':file.endsWith('.json')?'application/json':file.endsWith('.css')?'text/css':'text/javascript'});
 });
 if(language==='csharp')runtimeIdentity=await(await context.request.get(new URL('/version.json',frameUrl).href)).json();
 const page=await context.newPage();page.setDefaultTimeout(100000);const active=new Set(),errors=[];let workers=0;
 page.on('worker',w=>{workers++;active.add(w);w.on('close',()=>active.delete(w));});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.waitForFunction(()=>document.documentElement.dataset.consumerReady==='true');assert.equal(workers,0,'Runtime is lazy.');assert.equal(page.frames().length,1,'No runtime iframe before Run.');
 const cleanup=async()=>{await page.waitForFunction(()=>!document.querySelector('iframe'));for(let i=0;i<100&&(active.size||page.frames().length!==1);i++)await new Promise(r=>setTimeout(r,50));assert.equal(active.size,0);assert.equal(page.frames().length,1);};
 const result=await exerciseConsumer(page,choice,cleanup);
 if(language==='csharp'){
  // The existing trimmed HTTPS runtime compiles this framework call but cannot invoke it.
  // Keep the measured compatibility gap visible rather than treating references as full .NET support.
  const probe=sample('csharp');await page.locator('#source').fill(probe.source);await page.locator('#stdin').fill(probe.stdin);
  await page.locator('#programmatic').click();await page.locator('#api-status').getByText('succeeded',{exact:true}).waitFor();
  const observed=JSON.parse(await page.locator('#api-result').textContent());assert.equal(observed.outcome,'script-error',JSON.stringify(observed));await cleanup();
  result.compatibilityObservations=[{source:probe.source,stdin:probe.stdin,result:observed,scope:'Existing trimmed HTTPS runtime; compilation references do not guarantee all framework methods survive trimming.'}];
  result.limitations.push('Numeric parsing probe compiles but reports an invocation exception on the existing trimmed HTTPS runtime.');
 }
 assert.deepEqual(errors,[]);
 await writeFile(`dist/consumer-acceptance-${language}-browser.json`,JSON.stringify({schemaVersion:1,identity:candidate.identity,browser:await browser.version(),viewport:'390x844',runtimeIdentity,provisioning:language==='csharp'?'Configured existing static HTTPS runtime; independent installed app is fulfilled at its permitted origin, not deployed.':'Independently extracted runtime on a separate loopback origin.',runners:[result]},null,2)+'\n');
 console.log({runner:choice.id,...candidate.identity,browser:await browser.version(),checks:result.checks,observations:result.observations});
}finally{await browser?.close();await servers?.close();await candidate.cleanup();}
