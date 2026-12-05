import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, copyFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
const run = (command, args, cwd = process.cwd(), timeout = 120000) => execFileSync(command, args, { cwd, encoding: 'utf8', timeout, stdio: ['ignore','pipe','pipe'] });
const root = await mkdtemp(join(tmpdir(), 'trypane-go-package-'));
try {
  await mkdir('dist/package', { recursive: true });
  const packed = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', resolve('dist/package')]))[0];
  const host = join(root, 'consumer'); await mkdir(host);
  await writeFile(join(host, 'package.json'), '{"type":"module","private":true}');
  run('npm', ['install','--offline','--ignore-scripts','--no-audit','--no-fund',resolve('dist/package',packed.filename)], host);
  const runtime = join(root, 'runtime'); await mkdir(join(runtime, 'go'), { recursive: true });
  for (const name of ['container-runner.mjs','snippet-limits.mjs']) await copyFile('prototype/'+name, join(runtime,name));
  for (const name of ['run.mjs','Dockerfile','execute.sh']) await copyFile('prototype/go/'+name, join(runtime,'go',name));
  await copyFile('NOTICE.md', join(runtime,'NOTICE.md'));
  await copyFile('LICENSE', join(runtime,'LICENSE'));
  await writeFile(join(runtime,'LICENSE.go'),run('docker',['run','--rm','--entrypoint','cat','trypane-go-prototype:local-v1','/usr/local/go/LICENSE']));
  const module = await import(pathToFileURL(join(host,'node_modules/trypane/src/adapters/go-local.mjs')));
  const pkg = JSON.parse(await readFile(join(host,'node_modules/trypane/package.json'),'utf8'));
  const image = 'trypane-go-prototype:local-v1';
  const metadata = { schemaVersion:1, bundleId:'go-local', bundleVersion:'0.1.0', sourceCommit:run('git',['rev-parse','HEAD']).trim(), buildVariant:'docker-cli-ipc-v1',
    libraryCompatibility:{ testedVersions:[pkg.version], adapterContract:1 }, protocol:'trypane-local-result-v1',
    engines:{ go:run('docker',['run','--rm','--entrypoint','go',image,'version']).trim() },
    toolchain:{ node:process.version, dockerImage:run('docker',['image','inspect',image,'--format','{{.Id}}']).trim() },
    entry:'go/run.mjs',deployment:{mode:'local-cli',requiredHeaders:[]},capabilities:module.goLocalCapabilities,
    licenses:[{path:'LICENSE',component:'TryPane source (Apache-2.0)'},{path:'NOTICE.md',component:'TryPane source notices; SDK image separately provisioned'},{path:'LICENSE.go',component:'Go toolchain, image provisioned separately'}] };
  await writeFile(join(root,'metadata.json'),JSON.stringify(metadata));
  const cli=join(host,'node_modules/trypane/tools/runtime-manifest-cli.mjs');
  run(process.execPath,[cli,'create',runtime,join(root,'metadata.json')]);
  run(process.execPath,[cli,'verify',runtime]);
  run('tar',['-czf',resolve('dist/package/trypane-go-local-runtime-candidate.tar.gz'),'-C',runtime,'.']);
  await rm(runtime,{recursive:true,force:true}); await mkdir(runtime);
  run('tar',['-xzf',resolve('dist/package/trypane-go-local-runtime-candidate.tar.gz'),'-C',runtime]);
  run(process.execPath,[cli,'verify',runtime]);
  const runtimeArchive=resolve('dist/package/trypane-go-local-runtime-candidate.tar.gz');
  await writeFile(runtimeArchive+'.sha256',createHash('sha256').update(await readFile(runtimeArchive)).digest('hex')+'  trypane-go-local-runtime-candidate.tar.gz\n');
  const checks=[];
  for (const name of ['server.mjs','consumer.ts','index.html']) await copyFile('examples/go-local-consumer/'+name,join(host,name));
  await writeFile(join(host,'types.mts'), `import { createGoLocalAdapter } from 'trypane/adapters/go-local';
import type { ScriptAdapter } from 'trypane';
const adapter: ScriptAdapter = createGoLocalAdapter({ runnerPath: '/runtime/go/run.mjs' });`);
  await writeFile(join(host,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,noEmit:true,lib:['ES2022','DOM']},files:['consumer.ts','types.mts']}));
  run(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'-p',join(host,'tsconfig.json')]);
  await mkdir(join(host,'public'));
  await copyFile(join(host,'index.html'),join(host,'public/index.html'));
  await build({absWorkingDir:host,entryPoints:['consumer.ts'],outfile:join(host,'public/consumer.js'),bundle:true,format:'esm',platform:'browser',metafile:true}).then(result=>{
    assert(Object.keys(result.metafile.inputs).every(path=>path==='consumer.ts'||path.startsWith('node_modules/trypane/')));
  });
  checks.push('offline installed tarball; public exports and declarations; pane/CSS bundled only from installed package; independent runtime manifest/checksum');
  const fixture = await readFile('examples/go-local-consumer/check-api.mjs','utf8');
  await writeFile(join(host,'check.mjs'),fixture);
  const apiReport=JSON.parse(run(process.execPath,[join(host,'check.mjs'),join(runtime,'go/run.mjs')],host,600000));
  checks.push('installed API: varied scripts, Unicode/EOF, streams, errors, guest exit collisions, input/output/deadline bounds, cancellation, cleanup and recovery');
  const { chromium }=await import('playwright');
  const server=spawn(process.execPath,[join(host,'server.mjs'),join(runtime,'go/run.mjs')]);
  server.stderr.pipe(process.stderr); const closed=new Promise(resolve=>server.once('close',resolve));
  let browser;
  try {
    const origin=await Promise.race([(async()=>{let text='';for await(const chunk of server.stdout){text+=chunk;const match=text.match(/http:\/\/127\.0\.0\.1:\d+/);if(match)return match[0];}throw Error('Server closed.');})(),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Server startup timed out')),5000);timer.unref();})]);
    assert.equal((await fetch(origin+'/run',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:'{}'})).status,403);
    browser=await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
    const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(90000);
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
      const program=(imports,body)=>`package main\nimport (${imports})\nfunc main(){${body}}`;
      assert.equal((await execute(program('"encoding/json";"fmt";"os"','var a []int;json.NewDecoder(os.Stdin).Decode(&a);sum:=0;for _,v:=range a{sum+=v};fmt.Println(sum)'),'[10,12,20]')).stdout,'42\n');
      assert.equal((await execute(program('"fmt";"io";"os"','a,_:=io.ReadAll(os.Stdin);b,_:=io.ReadAll(os.Stdin);fmt.Printf("%s\\nEOF:%d\\n",a,len(b))'),'élan 東京')).stdout,'élan 東京\nEOF:0\n');
      assert.match((await execute(program('"fmt"','fmt.Println(missing)'),'','script-error')).stderr,/undefined: missing/);
      await execute(program('"fmt";"strings"','fmt.Print(strings.Repeat("x",100000))'),'','limit-exceeded');
      const loop=program('"fmt";"time"','fmt.Println("Running");time.Sleep(time.Hour)');
      await page.locator('#source').fill(loop);await page.locator('#stdin').fill('retain');
      if(mode==='api') {await page.locator('#programmatic').click();await page.locator('#api-output').getByText('Running',{exact:false}).waitFor();await page.locator('#cancel-api').click();await page.locator('#api-status').getByText('cancelled',{exact:true}).waitFor();}
      else {await pane.getByRole('button',{name:'Run',exact:true}).click();await pane.locator('.try-pane__output').getByText('Running',{exact:false}).waitFor();await pane.getByRole('button',{name:'Cancel',exact:true}).click();await pane.getByRole('status').getByText('Cancelled',{exact:true}).waitFor();}
      assert.equal(await page.locator('#stdin').inputValue(),'retain');assert.equal(await page.locator('#source').inputValue(),loop);
      // The fetch abort precedes Docker cleanup. Poll for removal before starting again.
      for(let attempt=0;attempt<100;attempt++) {if(!run('docker',['ps','-aq','--filter','name=trypane-go-']).trim())break;await new Promise(resolve=>setTimeout(resolve,100));}
      assert.equal((await execute(program('"fmt"','fmt.Println("Recovered")'))).stdout,'Recovered\n');
    }
    assert.deepEqual(errors,[]);
    checks.push('installed pane/API loopback: edited scripts, input/EOF, compiler errors/output bounds, active cancel retains source/input, fresh rerun');
    await writeFile('dist/go-local-package-report.json',JSON.stringify({sourceCommit:metadata.sourceCommit,package:packed.filename,engines:metadata.engines,toolchain:metadata.toolchain,browser:await browser.version(),checks,apiAcceptance:apiReport,browserGo:'unsupported; see Go compiler/FS feasibility report and docs/GO-RUNNER.md'},null,2)+'\n');
  } finally {await browser?.close();server.kill('SIGTERM');await closed;}
} finally { await rm(root,{recursive:true,force:true}); }
