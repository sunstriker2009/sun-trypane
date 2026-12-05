import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, copyFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const run = (command, args, cwd = process.cwd()) => execFileSync(command, args, { cwd, encoding: 'utf8', timeout: 120000, stdio: ['ignore','pipe','pipe'] });
const root = await mkdtemp(join(tmpdir(), 'trypane-csharp-package-'));
try {
  await mkdir('dist/package', { recursive: true });
  const packed = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', resolve('dist/package')]))[0];
  const host = join(root, 'consumer'); await mkdir(host);
  await writeFile(join(host, 'package.json'), '{"type":"module","private":true}');
  run('npm', ['install','--offline','--ignore-scripts','--no-audit','--no-fund',resolve('dist/package',packed.filename)], host);
  const runtime = join(root, 'runtime'); await mkdir(join(runtime, 'csharp'), { recursive: true });
  for (const name of ['container-runner.mjs','snippet-limits.mjs']) await copyFile('prototype/'+name, join(runtime,name));
  for (const name of ['run.mjs','Dockerfile','execute.sh','Snippet.csproj','NuGet.Config']) await copyFile('prototype/csharp/'+name, join(runtime,'csharp',name));
  await copyFile('NOTICE.md', join(runtime,'NOTICE.md'));
  await copyFile('LICENSE', join(runtime,'LICENSE'));
  const module = await import(pathToFileURL(join(host,'node_modules/trypane/src/adapters/csharp-local.mjs')));
  const pkg = JSON.parse(await readFile(join(host,'node_modules/trypane/package.json'),'utf8'));
  const image = 'trypane-csharp-prototype:local-v2';
  const metadata = { schemaVersion:1, bundleId:'csharp-local', bundleVersion:'0.1.0', sourceCommit:run('git',['rev-parse','HEAD']).trim(), buildVariant:'docker-cli-ipc-v1',
    libraryCompatibility:{ testedVersions:[pkg.version], adapterContract:1 }, protocol:'trypane-local-result-v1',
    engines:{ dotnet:run('docker',['run','--rm','--entrypoint','dotnet',image,'--version']).trim() },
    toolchain:{ node:process.version, dockerImage:run('docker',['image','inspect',image,'--format','{{.Id}}']).trim() },
    entry:'csharp/run.mjs',deployment:{mode:'local-cli',requiredHeaders:[]},capabilities:module.cSharpLocalCapabilities,
    licenses:[{path:'LICENSE',component:'TryPane source (Apache-2.0)'},{path:'NOTICE.md',component:'TryPane source notices; SDK image separately provisioned'}] };
  await writeFile(join(root,'metadata.json'),JSON.stringify(metadata));
  const cli=join(host,'node_modules/trypane/tools/runtime-manifest-cli.mjs');
  run(process.execPath,[cli,'create',runtime,join(root,'metadata.json')]);
  run(process.execPath,[cli,'verify',runtime]);
  run('tar',['-czf',resolve('dist/package/trypane-csharp-local-runtime-candidate.tar.gz'),'-C',runtime,'.']);
  const fixture = `
import assert from 'node:assert/strict';
import { RunController } from 'trypane';
import { createCSharpLocalAdapter } from 'trypane/adapters/csharp-local';
const adapter=createCSharpLocalAdapter({ runnerPath:process.argv[2] });
const states=[]; let entered;
const controller=new RunController(adapter,state=>states.push(state),output=>{ if(output.text.includes('Running')) entered?.(); });
const execute=async(source,stdin='')=>{ await controller.start(()=>({language:'csharp',source,stdin})); const state=states.at(-1); assert.equal(state.status,'succeeded'); return state.result; };
let result=await execute('Console.WriteLine(Console.ReadLine()); Console.Error.WriteLine("done");','élan 東京');
assert.equal(result.outcome,'completed'); assert.equal(result.stdout,'élan 東京\\n'); assert.match(result.stderr,/done/);
result=await execute('Console.WriteLine(unknown);'); assert.equal(result.outcome,'script-error'); assert.match(result.stderr,/CS0103/); assert.equal(result.diagnostics[0].phase,'unknown');
result=await execute('return 124;'); assert.equal(result.outcome,'script-error'); assert.equal(result.exitCode,124);
result=await execute("Console.Write(new string('x',70000));"); assert.equal(result.outcome,'limit-exceeded');
let release; const started=new Promise(resolve=>{entered=resolve;});
const active=controller.start(()=>({language:'csharp',source:'Console.WriteLine("Running"); while(true) { }'}));
await Promise.race([started,new Promise((_,reject)=>{ const timer=setTimeout(()=>reject(Error('Run did not enter')),45000);timer.unref(); })]);
controller.cancel(); await active; assert.equal(states.at(-1).status,'cancelled');
result=await execute('Console.WriteLine("Recovered");'); assert.equal(result.stdout,'Recovered\\n'); controller.dispose();
console.log('Installed local C# adapter passed: source/stdin, compiler diagnostics, guest exit collision, output bound, cancellation/cleanup and recovery.');
`;
  await writeFile(join(host,'check.mjs'),fixture);
  console.log(run(process.execPath,[join(host,'check.mjs'),join(runtime,'csharp/run.mjs')],host));
} finally { await rm(root,{recursive:true,force:true}); }
