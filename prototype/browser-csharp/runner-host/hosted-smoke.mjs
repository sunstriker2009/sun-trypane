import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const app='https://sunstriker2009.github.io',base=app+'/sun-trypane/previews/csharp/';
const runner='https://trypane-csharp-runner.right-candy-6176.chatgpt.site';
const browser=await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:390,height:844}});
 if(process.env.TRYPANE_CS_HOST_ROOT)await context.route(base+'**',async route=>{
   const file=new URL(route.request().url()).pathname.slice(new URL(base).pathname.length)||'index.html';
   if(!/^(index\.html|demo\.css|dist\/[A-Za-z0-9/.-]+\.js)$/.test(file)||file.includes('..'))return route.abort();
   await route.fulfill({body:await readFile(resolve(process.env.TRYPANE_CS_HOST_ROOT,file)),contentType:file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'text/javascript'});
 });
 const inventory=await (await context.request.get(runner+'/version.json')).json();
 assert.equal(inventory.artifactId,15353889908);assert.equal(inventory.appOrigin,app);
 for(const file of ['/frame','/frame.mjs','/dist/compiler/wwwroot/editable-worker.mjs']){
   const response=await context.request.get(runner+file);assert.equal(response.status(),200);
   assert.equal(createHash('sha256').update(await response.body()).digest('hex'),inventory.assets[file]);
   assert.equal(response.headers()['x-content-type-options'],'nosniff');assert.match(response.headers()['cache-control'],/no-transform/);
   assert.match(response.headers()['content-security-policy'],/frame-ancestors https:\/\/sunstriker2009.github.io/);
 }
 assert.equal((await context.request.post(runner+'/frame',{data:'probe'})).status(),405);
 const page=await context.newPage();page.setDefaultTimeout(60000);const errors=[],workers=new Set();
 page.on('pageerror',error=>errors.push(error.message));page.on('worker',worker=>{workers.add(worker);worker.on('close',()=>workers.delete(worker));});
 await page.goto(base);
 const source=page.getByLabel('C# source'),input=page.getByLabel('Preset input'),result=page.locator('.try-pane__result'),status=page.getByRole('status');
 async function cleanup(){await page.waitForFunction(()=>document.querySelectorAll('iframe').length===0);for(let i=0;i<100&&(workers.size||page.frames().length!==1);i++)await new Promise(r=>setTimeout(r,50));assert.equal(workers.size,0);assert.equal(page.frames().length,1);}
 async function execute(code,outcome='completed') {await source.fill(code);await page.getByRole('button',{name:'Run',exact:true}).click();await page.waitForFunction(expected=>document.querySelector('.try-pane__result')?.dataset.outcome===expected,outcome);await cleanup();}
 await input.fill('élan 東京');const start=Date.now();
 await execute('Console.WriteLine(Console.ReadLine()?.ToUpperInvariant()); Console.Error.WriteLine("done");');
 assert.equal(await result.locator('[data-stream="stdout"]').textContent(),'ÉLAN 東京\n');assert.equal(await result.locator('[data-stream="stderr"]').textContent(),'done\n');const observedFirstMs=Date.now()-start;
 await execute('Console.WriteLine(unknown);','compilation-error');assert.match(await result.textContent(),/CS0103/);
 await execute('throw new InvalidOperationException("test");','script-error');
 await execute("Console.Write(new string('x',5000));",'limit-exceeded');assert.equal((await result.locator('[data-stream="stdout"]').textContent()).length,4096);
 await execute('while(true){}','runner-error');assert.match(await result.textContent(),/timed out/i);
 await source.fill('while(true){}');await page.getByRole('button',{name:'Run',exact:true}).click();await page.getByText('Progress: Execution started.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();await status.getByText('Cancelled',{exact:true}).waitFor();await cleanup();
 assert.equal(await source.inputValue(),'while(true){}');assert.equal(await input.inputValue(),'élan 東京');
 await execute('Console.WriteLine("Recovered");');assert.equal(await result.locator('[data-stream="stdout"]').textContent(),'Recovered\n');
 const apiResult=await page.evaluate(async runner=>{
   const {RunController}=await import('./dist/src/runner.js');
   const {createCSharpScriptAdapter}=await import('./dist/src/adapters/csharp.js');
   let result;
   const controller=new RunController(createCSharpScriptAdapter(new URL(runner+'/frame')),state=>{if(state.status==='succeeded')result=state.result;});
   try { await controller.start(()=>({language:'csharp',source:'Console.WriteLine("API execution");'}));return result; }
   finally { controller.dispose(); }
 },runner);
 assert.equal(apiResult.outcome,'completed');assert.equal(apiResult.stdout,'API execution\n');await cleanup();
 assert.deepEqual(errors,[]);
 const report={browser:await browser.version(),editor:process.env.TRYPANE_CS_HOST_ROOT?'staged at intended Pages origin':'live Pages',runner,candidateSource:inventory.candidateSourceCommit,observedFirstMs,checks:['programmatic shared API','real HTTPS compilation/execution','edited source/stdin','streams','compiler/guest errors','output bound','frame deadline','cancel retains fields','fresh rerun','worker/frame cleanup'],limitations:['Chromium viewport is not phone acceptance','cache/network/total memory uncontrolled']};
 await writeFile('dist/csharp-hosted-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
}finally{await browser.close();}
