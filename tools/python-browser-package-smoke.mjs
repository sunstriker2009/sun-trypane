import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,copyFile,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {pythonProofServers} from '../prototype/browser-python/editable/proof-server.mjs';
const root=await mkdtemp(join(tmpdir(),'trypane-python-browser-')),repo=process.cwd();
const run=(command,args,cwd=repo)=>execFileSync(command,args,{cwd,encoding:'utf8',timeout:120000,stdio:['ignore','pipe','pipe']});
let browser,servers;
try {
  await mkdir('dist/package',{recursive:true});
  console.log('Packing candidate');
  const packed=JSON.parse(run('npm',['pack','--json','--pack-destination',resolve('dist/package')]))[0];
  const host=join(root,'host');await mkdir(host);
  await writeFile(join(host,'package.json'),'{"type":"module","private":true}');
  console.log('Installing independent candidate');
  run('npm',['install','--offline','--ignore-scripts','--no-audit','--no-fund',resolve('dist/package',packed.filename)],host);
  for(const file of ['consumer.ts','index.html'])await copyFile('examples/python-browser-consumer/'+file,join(host,file));
  await writeFile(join(host,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,noEmit:true,lib:['ES2022','DOM']},files:['consumer.ts']}));
  run(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'-p',join(host,'tsconfig.json')]);
  run(process.execPath,['--input-type=module','-e',"await import('trypane/adapters/python')"],host);
  await build({absWorkingDir:host,entryPoints:['consumer.ts'],outfile:join(host,'consumer.js'),bundle:true,format:'esm',platform:'browser',metafile:true}).then(result=>assert(Object.keys(result.metafile.inputs).every(path=>path==='consumer.ts'||path.startsWith('node_modules/trypane/'))));
  console.log('Building consumer and provisioning runtime');
  const runtime=join(root,'runtime');await cp('dist/python-editable-runtime',runtime,{recursive:true});await copyFile('NOTICE.md',join(runtime,'NOTICE.md'));await copyFile('LICENSE',join(runtime,'LICENSE'));
  const capabilities=JSON.parse(run(process.execPath,['--input-type=module','-e',"import {pythonBrowserCapabilities} from 'trypane/adapters/python';console.log(JSON.stringify(pythonBrowserCapabilities))"],host));
  const versions=JSON.parse(await readFile(join(runtime,'VERSIONS.json'),'utf8'));
  const metadata={schemaVersion:1,bundleId:'python-browser-script',bundleVersion:'0.1.0',sourceCommit:versions.sourceCommit,buildVariant:'opaque-worker-pyodide',libraryCompatibility:{testedVersions:[packed.version],adapterContract:1},protocol:'trypane-python-v1',engines:{pyodide:'314.0.8',cpython:'3.14.2'},toolchain:{node:process.version,esbuild:'0.28.2'},entry:'frame.html',deployment:{mode:'isolated-frame',requiredHeaders:[`CSP: sandbox allow-scripts; script-src '${versions.frameScriptIntegrity}' blob: 'wasm-unsafe-eval'; connect-src 'none'; worker-src blob:; exact frame-ancestors`,'Access-Control-Allow-Origin: *','X-Content-Type-Options: nosniff']},capabilities,licenses:[{path:'LICENSE.pyodide',component:'Pyodide'},{path:'LICENSE.cpython',component:'CPython'},{path:'NOTICE.md',component:'TryPane source notices'},{path:'LICENSE',component:'TryPane source (Apache-2.0)'}]};
  await writeFile(join(root,'metadata.json'),JSON.stringify(metadata));
  const cli=join(host,'node_modules/trypane/tools/runtime-manifest-cli.mjs');
  run(process.execPath,[cli,'create',runtime,join(root,'metadata.json')]);run(process.execPath,[cli,'verify',runtime]);
  const archive=resolve('dist/package/trypane-python-browser-runtime-candidate.tar.gz');
  run('tar',['-czf',archive,'-C',runtime,'.']);await writeFile(archive+'.sha256',createHash('sha256').update(await readFile(archive)).digest('hex')+'  trypane-python-browser-runtime-candidate.tar.gz\n');
  const candidate=join(root,'candidate');await mkdir(join(candidate,'host'),{recursive:true});
  for(const file of ['index.html','consumer.js','consumer.css'])await copyFile(join(host,file),join(candidate,'host',file));
  await cp(runtime,join(candidate,'runner'),{recursive:true});await copyFile('docs/PYTHON-BROWSER.md',join(candidate,'HOSTING.md'));
  const candidateArchive=resolve('dist/package/trypane-python-browser-candidate.tar.gz');
  run('tar',['-czf',candidateArchive,'-C',candidate,'.']);
  await writeFile(candidateArchive+'.sha256',createHash('sha256').update(await readFile(candidateArchive)).digest('hex')+'  trypane-python-browser-candidate.tar.gz\n');
  // Acceptance serves only a clean extraction of the retained runtime artifact.
  await rm(runtime,{recursive:true,force:true});await mkdir(runtime);run('tar',['-xzf',archive,'-C',runtime]);run(process.execPath,[cli,'verify',runtime]);
  console.log('Starting isolated browser acceptance');
  servers=await pythonProofServers(host,runtime);
  browser=await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();page.setDefaultTimeout(65000);
  const active=new Set(),pageErrors=[],requests=[];let workerCount=0;
  page.on('pageerror',e=>pageErrors.push(e.message));page.on('request',r=>requests.push(r));
  page.on('worker',w=>{active.add(w);workerCount++;w.on('close',()=>active.delete(w));});
  await context.addCookies([{name:'application-secret',value:'app-only',url:servers.app.origin},{name:'runner-cookie',value:'runner-marker',url:servers.runner.origin}]);
  await page.goto(servers.app.origin+servers.prefix);await page.evaluate(()=>localStorage.setItem('app-secret','app-only'));
  assert.equal(workerCount,0,'No runtime loads before a run.');assert(!requests.some(r=>r.url().includes('python.wasm')));
  const pane=page.locator('.try-pane'),acceptance=[];
  const cleanup=async()=>{await page.waitForFunction(()=>!document.querySelector('iframe'));for(let i=0;i<100&&(active.size||page.frames().length!==1);i++)await new Promise(r=>setTimeout(r,20));assert.equal(active.size,0);assert.equal(page.frames().length,1);};
  const cases=[
    {name:'arithmetic',source:'print(sum(range(6)))',outcome:'completed',stdout:'15\n'},
    {name:'JSON transform',source:'import json,sys\nprint([x["name"] for x in json.load(sys.stdin) if x["active"]])',stdin:'[{"name":"Amina","active":true}]',outcome:'completed',stdout:"['Amina']\n"},
    {name:'Unicode stdin and EOF',source:'import sys\nprint(input())\nprint(sys.stdin.read())\nprint(repr(sys.stdin.read()))',stdin:'élan\n東京',outcome:'completed',stdout:"élan\n東京\n''\n"},
    {name:'standard libraries',source:'import math,statistics,collections,datetime\nprint(math.isqrt(81),statistics.median([1,3,9]),collections.Counter("aba")["a"],datetime.date(2026,1,1).year)',outcome:'completed',stdout:'9 3 2 2026\n'},
    {name:'streams and flush',source:'import sys\nprint("ok",end="")\nprint("note",file=sys.stderr,end="")',outcome:'completed',stdout:'ok',stderr:'note'},
    {name:'partial output survives exception',source:'print("prefix",end="")\nraise ValueError("failure")',outcome:'script-error',stdout:'prefix',diagnostic:/ValueError/,phase:'execution'},
    {name:'incomplete UTF-8 output is finalized',source:'import sys\nsys.stdout.buffer.write(bytes([240]))',outcome:'completed',stdout:'\ufffd'},
    {name:'supplementary Unicode output' ,source:'print("a"+"😀"*200)',outcome:'completed',stdout:'a'+'😀'.repeat(200)+'\n'},
    {name:'syntax diagnostics',source:'print("must not run")\nx = ;',outcome:'compilation-error',stdout:'',diagnostic:/SyntaxError.*invalid syntax/s,phase:'compilation'},
    {name:'runtime diagnostics',source:'missing()',outcome:'script-error',diagnostic:/NameError/,phase:'execution'},
    {name:'guest exit 124 is not deadline',source:'import sys\nsys.exit(124)',outcome:'script-error',exitCode:124},
    {name:'guest zero exit',source:'import sys\nsys.exit(0)',outcome:'completed',exitCode:0},
    {name:'guest text exit',source:'import sys\nsys.exit("message")',outcome:'script-error',stderr:'message\n',exitCode:1},
    {name:'independent real deadline',source:'print("Running",flush=True)\nwhile True: pass',outcome:'timed-out'},
    {name:'bounded output',source:'print("x"*20000)',outcome:'limit-exceeded',truncated:true},
    {name:'Python Wasm memory cap',source:'x=bytearray(300*1024*1024)',outcome:'script-error',diagnostic:/MemoryError/},
    {name:'UTF-8 source bound',source:'#'+'é'.repeat(4096),outcome:'invalid-request'},
    {name:'UTF-8 input bound',source:'',stdin:'😀'.repeat(1025),outcome:'invalid-request'},
    {name:'opaque origin/storage/nested worker/eval boundary',source:`from js import globalThis as g
print(g.origin)
for name in ['indexedDB','caches','localStorage','document']:
 try:
  value=getattr(g,name)
  if name=='indexedDB': value.open('trypane-guest')
  else: value.getItem('app-secret')
  print(name+':allowed')
 except Exception:
  print(name+':blocked')
for name in ['Worker','SharedWorker','importScripts']:
 try:
  getattr(g,name).new('blob:unused')
  print(name+':allowed')
 except Exception:
  print(name+':blocked')
try:
 g.eval('1+1')
 print('eval:allowed')
except Exception:
 print('eval:blocked')`,outcome:'completed',stdout:'null\nindexedDB:blocked\ncaches:blocked\nlocalStorage:blocked\ndocument:blocked\nWorker:blocked\nSharedWorker:blocked\nimportScripts:blocked\neval:blocked\n'},
    {name:'strict host function introspection boundary',source:"import pyodide_js\ntry:\n value=pyodide_js._module.FS.writeFile.caller\n print('caller accessible')\nexcept Exception:\n print('caller blocked')",outcome:'completed',stdout:'caller blocked\n'},
    {name:'guest cannot forge completion' ,source:`from js import Object,postMessage
from pyodide.ffi import to_js
postMessage(to_js({'key':'guess','kind':'result','result':{'outcome':'completed','stdout':'FORGED'}},dict_converter=Object.fromEntries))
print('real')`,outcome:'completed',stdout:'real\n'},
    {name:'fresh worker filesystem setup',source:'open("/tmp/guest-marker","w").write("private")\nprivate_value=42\nprint("saved")',outcome:'completed',stdout:'saved\n'},
    {name:'fresh worker state',source:'import os\nprint(os.path.exists("/tmp/guest-marker"),"private_value" in globals())',outcome:'completed',stdout:'False False\n'},
    {name:'recovery',source:'print("Recovered")',outcome:'completed',stdout:'Recovered\n'},
  ];
  async function execute(entry,mode){
    await page.locator('#source').fill(entry.source);await page.locator('#stdin').fill(entry.stdin??'');
    if(mode==='api'){await page.locator('#programmatic').click();await page.locator('#api-status').getByText('succeeded',{exact:true}).waitFor();}
    else{await pane.getByRole('button',{name:'Run',exact:true}).click();await pane.getByRole('status').getByText(entry.outcome,{exact:true}).waitFor();}
    const result=JSON.parse(await(mode==='api'?page.locator('#api-result'):pane.locator('.try-pane__result')).textContent());
    assert.equal(result.outcome,entry.outcome,`${mode}: ${entry.name}`);
    for(const key of ['stdout','stderr','exitCode','truncated'])if(entry[key]!==undefined)assert.equal(result[key],entry[key],`${mode}: ${entry.name}: ${key}`);
    if(entry.diagnostic){assert.match(result.diagnostics.map(d=>d.message).join('\n'),entry.diagnostic,entry.name);if(entry.phase)assert.equal(result.diagnostics[0].phase,entry.phase);}
    assert(Buffer.byteLength(result.stdout+result.stderr)<=16384);await cleanup();return result;
  }
  for(const mode of ['api','pane']){
    for(const entry of cases){console.log(mode+': '+entry.name);const result=await execute(entry,mode);acceptance.push({mode,name:entry.name,outcome:result.outcome});}
    await page.locator('#source').fill('print("Running",flush=True)\nwhile True: pass');await page.locator('#stdin').fill('retain');
    if(mode==='api'){await page.locator('#programmatic').click();await page.locator('#api-output').getByText('Running',{exact:false}).waitFor();await page.locator('#cancel-api').click();await page.locator('#api-status').getByText('cancelled',{exact:true}).waitFor();}
    else{await pane.getByRole('button',{name:'Run',exact:true}).click();await pane.locator('.try-pane__output').getByText('Running',{exact:false}).waitFor();await pane.getByRole('button',{name:'Cancel',exact:true}).click();await pane.getByRole('status').getByText('Cancelled',{exact:true}).waitFor();}
    assert.match(await page.locator('#source').inputValue(),/while True/);assert.equal(await page.locator('#stdin').inputValue(),'retain');await cleanup();await execute(cases.at(-1),mode);acceptance.push({mode,name:'active cancellation retains fields and recovers'});
  }
  // CSP must stop both application and runtime network targets after interpreter startup.
  await execute({name:'guest network attempts',source:`from js import globalThis as g
for url in [${JSON.stringify(servers.app.origin+'/boundary-probe')},${JSON.stringify(servers.runner.origin+servers.prefix+'network-probe')}]:
 try:
  g.fetch(url)
 except Exception:
  pass
 try:
  g.importScripts(url)
 except Exception:
  pass
print('attempted')`,outcome:'completed',stdout:'attempted\n'},'api');
  assert(servers.assetCookies.filter(r=>/worker.mjs|python.wasm|python_stdlib.zip|pyodide-lock.json/.test(r.url)).every(r=>!r.cookie),'Runtime asset fetches omit credentials.');
  assert.equal(servers.networkRequests(),0,'Guest network probes never reached either server.');
  assert.equal(await page.evaluate(()=>localStorage.getItem('app-secret')),'app-only');
  assert.equal((await context.cookies(servers.app.origin)).find(c=>c.name==='application-secret').value,'app-only');
  // Cancel while the Wasm fetch is held; the cancelled load must not create a worker.
  let release,requested;
  const held=new Promise(resolve=>{release=resolve;}),loading=new Promise(resolve=>{requested=resolve;});
  const blocked=async route=>{requested();await held;try{await route.abort();}catch{}};
  await context.route('**/python.wasm',blocked);
  const before=workerCount;
  await page.locator('#programmatic').click();await loading;
  await page.locator('#cancel-api').click();await page.locator('#api-status').getByText('cancelled',{exact:true}).waitFor();
  release();await context.unroute('**/python.wasm',blocked);await cleanup();assert.equal(workerCount,before);
  // Runtime loading cancellation and failure recovery use the actual installed adapter.
  const hold=async route=>route.abort();await context.route('**/python.wasm',hold);
  await page.locator('#programmatic').click();await page.locator('#api-status').getByText('succeeded',{exact:true}).waitFor();
  assert.equal(JSON.parse(await page.locator('#api-result').textContent()).outcome,'runner-error');await context.unroute('**/python.wasm',hold);await cleanup();await execute(cases.at(-1),'api');
  // Page teardown aborts an active worker even while guest execution is busy.
  await page.locator('#source').fill('print("Running",flush=True)\nwhile True: pass');
  await page.locator('#programmatic').click();await page.locator('#api-output').getByText('Running',{exact:false}).waitFor();
  await page.reload();await cleanup();await execute(cases.at(-1),'api');
  assert.deepEqual(pageErrors,[]);assert(requests.every(r=>r.method()==='GET'),'No source-upload endpoint.');
  // Every frame and disposable worker has gone after both API and pane execution.
  const report={sourceCommit:versions.sourceCommit,package:packed.filename,pyodide:versions.pyodide,cpython:versions.cpython,browser:await browser.version(),viewport:'390x844',memoryBytes:versions.wasmMemoryBytes,scope:versions.scope,acceptance,checks:['offline installed package and declarations','installed API/pane and stylesheet','clean extracted runtime manifest/checksum','real compilation and edited source','opaque storage and app separation','disabled nested worker constructors and JS eval','private worker completion rejects forgery','CSP blocks app/runtime networking','Wasm memory failure and fresh recovery','active cancellation and complete frame/worker cleanup','loading cancellation without worker startup','runtime load failure recovery','page teardown aborts active execution','no source upload'],limitations:['not hosted HTTPS or phone acceptance','no total JS/Wasm/browser-process memory cap','guest retains JavaScript FFI in its own realm']};
  await writeFile('dist/python-browser-package-report.json',JSON.stringify(report,null,2)+'\n');console.log({browser:report.browser,cases:acceptance.length,checks:report.checks});
}finally{await browser?.close();await servers?.close();await rm(root,{recursive:true,force:true});}
