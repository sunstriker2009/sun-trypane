import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, copyFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
const run = (command, args, cwd = process.cwd()) => execFileSync(command, args, { cwd, encoding: 'utf8', timeout: 120000, stdio: ['ignore','pipe','pipe'] });
const root = await mkdtemp(join(tmpdir(), 'trypane-python-package-'));
try {
  await mkdir('dist/package', { recursive: true });
  const packed = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', resolve('dist/package')]))[0];
  const host = join(root, 'consumer'); await mkdir(host);
  await writeFile(join(host, 'package.json'), '{"type":"module","private":true}');
  run('npm', ['install','--offline','--ignore-scripts','--no-audit','--no-fund',resolve('dist/package',packed.filename)], host);
  const runtime = join(root, 'runtime'); await mkdir(join(runtime, 'python'), { recursive: true });
  for (const name of ['container-runner.mjs','snippet-limits.mjs']) await copyFile('prototype/'+name, join(runtime,name));
  for (const name of ['run.mjs','Dockerfile','execute.sh']) await copyFile('prototype/python/'+name, join(runtime,'python',name));
  await copyFile('NOTICE.md', join(runtime,'NOTICE.md'));
  await copyFile('LICENSE', join(runtime,'LICENSE'));
  const module = await import(pathToFileURL(join(host,'node_modules/trypane/src/adapters/python-local.mjs')));
  const pkg = JSON.parse(await readFile(join(host,'node_modules/trypane/package.json'),'utf8'));
  const image = 'trypane-python-prototype:local-v1';
  const metadata = { schemaVersion:1, bundleId:'python-local', bundleVersion:'0.1.0', sourceCommit:run('git',['rev-parse','HEAD']).trim(), buildVariant:'docker-cli-ipc-v1',
    libraryCompatibility:{ testedVersions:[pkg.version], adapterContract:1 }, protocol:'trypane-local-result-v1',
    engines:{ python:run('docker',['run','--rm','--entrypoint','python3',image,'--version']).trim() },
    toolchain:{ node:process.version, dockerImage:run('docker',['image','inspect',image,'--format','{{.Id}}']).trim() },
    entry:'python/run.mjs',deployment:{mode:'local-cli',requiredHeaders:[]},capabilities:module.pythonLocalCapabilities,
    licenses:[{path:'LICENSE',component:'TryPane source (Apache-2.0)'},{path:'NOTICE.md',component:'TryPane source notices; SDK image separately provisioned'}] };
  await writeFile(join(root,'metadata.json'),JSON.stringify(metadata));
  const cli=join(host,'node_modules/trypane/tools/runtime-manifest-cli.mjs');
  run(process.execPath,[cli,'create',runtime,join(root,'metadata.json')]);
  run(process.execPath,[cli,'verify',runtime]);
  run('tar',['-czf',resolve('dist/package/trypane-python-local-runtime-candidate.tar.gz'),'-C',runtime,'.']);
  await rm(runtime,{recursive:true,force:true}); await mkdir(runtime);
  run('tar',['-xzf',resolve('dist/package/trypane-python-local-runtime-candidate.tar.gz'),'-C',runtime]);
  run(process.execPath,[cli,'verify',runtime]);
  const runtimeArchive=resolve('dist/package/trypane-python-local-runtime-candidate.tar.gz');
  await writeFile(runtimeArchive+'.sha256',createHash('sha256').update(await readFile(runtimeArchive)).digest('hex')+'  trypane-python-local-runtime-candidate.tar.gz\n');
  const checks=[];
  for (const name of ['server.mjs','consumer.ts','index.html']) await copyFile('examples/python-local-consumer/'+name,join(host,name));
  await writeFile(join(host,'types.mts'), `import { createPythonLocalAdapter } from 'trypane/adapters/python-local';
import type { ScriptAdapter } from 'trypane';
const adapter: ScriptAdapter = createPythonLocalAdapter({ runnerPath: '/runtime/python/run.mjs' });`);
  await writeFile(join(host,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,noEmit:true,lib:['ES2022','DOM']},files:['consumer.ts','types.mts']}));
  run(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'-p',join(host,'tsconfig.json')]);
  await mkdir(join(host,'public'));
  await copyFile(join(host,'index.html'),join(host,'public/index.html'));
  await build({absWorkingDir:host,entryPoints:['consumer.ts'],outfile:join(host,'public/consumer.js'),bundle:true,format:'esm',platform:'browser',metafile:true}).then(result=>{
    assert(Object.keys(result.metafile.inputs).every(path=>path==='consumer.ts'||path.startsWith('node_modules/trypane/')));
  });
  checks.push('offline installed tarball; public exports and declarations; pane/CSS bundled only from installed package; independent runtime manifest/checksum');
  const fixture = await readFile('examples/python-local-consumer/check-api.mjs','utf8');
  await writeFile(join(host,'check.mjs'),fixture);
  console.log(run(process.execPath,[join(host,'check.mjs'),join(runtime,'python/run.mjs')],host));
  checks.push('installed API: varied scripts, Unicode/EOF, streams, errors, guest exit collisions, input/output/deadline bounds, cancellation, cleanup and recovery');
  const { chromium }=await import('playwright');
  const server=spawn(process.execPath,[join(host,'server.mjs'),join(runtime,'python/run.mjs')]);
  server.stderr.pipe(process.stderr); const closed=new Promise(resolve=>server.once('close',resolve));
  let browser;
  try {
    const origin=await Promise.race([(async()=>{let text='';for await(const chunk of server.stdout){text+=chunk;const match=text.match(/http:\/\/127\.0\.0\.1:\d+/);if(match)return match[0];}throw Error('Server closed.');})(),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Server startup timed out')),5000);timer.unref();})]);
    assert.equal((await fetch(origin+'/run',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:'{}'})).status,403);
    browser=await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
    const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(30000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin);const pane=page.locator('.try-pane');
    for(const mode of ['api','pane']) {
      async function execute(source,stdin='',outcome='completed') {
        await page.locator('#source').fill(source);await page.locator('#stdin').fill(stdin);
        if(mode==='api'){await page.locator('#programmatic').click();await page.locator('#api-status').getByText('succeeded',{exact:true}).waitFor();}
        else {await pane.getByRole('button',{name:'Run',exact:true}).click();await pane.getByRole('status').getByText(outcome,{exact:true}).waitFor();}
        const result=JSON.parse(await (mode==='api'?page.locator('#api-result'):pane.locator('.try-pane__result')).textContent());
        assert.equal(result.outcome,outcome);return result;
      }
      assert.equal((await execute('import json, sys\nprint(sum(json.load(sys.stdin)))','[10,12,20]')).stdout,'42\n');
      assert.equal((await execute('import sys\nprint(sys.stdin.read())\nprint(repr(sys.stdin.read()))','élan 東京')).stdout,"élan 東京\n''\n");
      assert.match((await execute('missing()','','script-error')).stderr,/NameError/);
      assert.match((await execute('x = ;','','script-error')).stderr,/SyntaxError/);
      await execute('print("x"*100000)','','limit-exceeded');
      await execute('while True: pass','','timed-out');
      await page.locator('#source').fill('print("Running",flush=True)\nwhile True: pass');await page.locator('#stdin').fill('retain');
      if(mode==='api') {await page.locator('#programmatic').click();await page.locator('#api-output').getByText('Running',{exact:false}).waitFor();await page.locator('#cancel-api').click();await page.locator('#api-status').getByText('cancelled',{exact:true}).waitFor();}
      else {await pane.getByRole('button',{name:'Run',exact:true}).click();await pane.locator('.try-pane__output').getByText('Running',{exact:false}).waitFor();await pane.getByRole('button',{name:'Cancel',exact:true}).click();await pane.getByRole('status').getByText('Cancelled',{exact:true}).waitFor();}
      assert.equal(await page.locator('#stdin').inputValue(),'retain');assert.match(await page.locator('#source').inputValue(),/while True/);
      // The fetch abort precedes Docker cleanup. Poll for removal before starting again.
      for(let attempt=0;attempt<100;attempt++) {if(!run('docker',['ps','-aq','--filter','name=trypane-python-']).trim())break;await new Promise(resolve=>setTimeout(resolve,100));}
      assert.equal((await execute('print("Recovered")')).stdout,'Recovered\n');
    }
    assert.deepEqual(errors,[]);
    checks.push('installed pane and API through loopback: edited scripts, input/EOF, errors, output and deadline bounds, active cancel retains source/input, fresh rerun');
    await writeFile('dist/python-local-package-report.json',JSON.stringify({sourceCommit:metadata.sourceCommit,package:packed.filename,engines:metadata.engines,toolchain:metadata.toolchain,browser:await browser.version(),checks,browserPython:'not delivered; see docs/PYTHON-RUNNER.md'},null,2)+'\n');
  } finally {await browser?.close();server.kill('SIGTERM');await closed;}
} finally { await rm(root,{recursive:true,force:true}); }
