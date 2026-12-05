import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp,mkdir,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {build} from 'esbuild';
export const run=(cmd,args,cwd=process.cwd())=>execFileSync(cmd,args,{cwd,encoding:'utf8',timeout:120000,stdio:['ignore','pipe','pipe']});
export async function prepareConsumer(scriptPath='consumer.js') {
 const repo=process.cwd(),root=await mkdtemp(join(tmpdir(),'independent-consumer-')),host=join(root,'host');await mkdir(host);
 try {
  await mkdir('dist/package',{recursive:true});
  const packed=JSON.parse(run('npm',['pack','--json','--pack-destination',resolve('dist/package')]))[0];
  const archive=resolve('dist/package',packed.filename),packageSha256=createHash('sha256').update(await readFile(archive)).digest('hex');
  await writeFile(join(host,'package.json'),'{"name":"independent-script-consumer","private":true,"type":"module"}');
  run('npm',['install','--offline','--ignore-scripts','--no-audit','--no-fund',archive],host);
  const installed=join(host,'node_modules/trypane');
  const metadata=JSON.parse(await readFile(join(installed,'package.json'),'utf8'));
  assert.equal(metadata.name,'trypane');assert.equal(metadata.author,'sunsurfer');assert.equal(metadata.license,'Apache-2.0');assert.equal(metadata.private,true);
  for(const name of ['LICENSE','NOTICE.md'])assert.equal(await readFile(join(installed,name),'utf8'),await readFile(join(repo,name),'utf8'));
  for(const name of ['consumer.ts','server.mjs'])await copyFile('examples/independent-consumer/'+name,join(host,name));
  await writeFile(join(host,'index.html'),(await readFile('examples/independent-consumer/index.html','utf8')).replace('__CONSUMER_SCRIPT__',scriptPath));
  await writeFile(join(host,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,noEmit:true,lib:['ES2022','DOM']},files:['consumer.ts']}));
  run(process.execPath,[join(repo,'node_modules/typescript/bin/tsc'),'-p',join(host,'tsconfig.json')]);
  const outfile=join(host,scriptPath);await mkdir(resolve(outfile,'..'),{recursive:true});
  const bundled=await build({absWorkingDir:host,entryPoints:['consumer.ts'],outfile,bundle:true,format:'esm',platform:'browser',target:'es2022',metafile:true});
  assert(Object.keys(bundled.metafile.inputs).every(p=>p==='consumer.ts'||p.startsWith('node_modules/trypane/')));
  await copyFile(outfile.replace(/\.js$/,'.css'),join(host,'consumer.css'));
  return {root,host,archive,identity:{package:packed.filename,version:packed.version,packageSha256,sourceCommit:run('git',['rev-parse','HEAD']).trim(),platform:process.platform,node:process.version},cleanup:()=>rm(root,{recursive:true,force:true})};
 }catch(error){await rm(root,{recursive:true,force:true});throw error;}
}
export const sample=(language,environment='local')=>language==='javascript'?{source:'console.log(JSON.parse(readAll()).reduce((a,b)=>a+b,0));',stdin:'[10,12,20]'}:language==='python'?{source:'import json,sys\nprint(sum(json.load(sys.stdin)))',stdin:'[10,12,20]'}:language==='csharp'&&environment==='browser'?{source:'Console.WriteLine(Console.ReadLine()=="sum" ? 19+23 : -1);',stdin:'sum'}:language==='csharp'?{source:'Console.WriteLine(int.Parse(Console.ReadLine()!)+int.Parse(Console.ReadLine()!));',stdin:'19\n23'}:{source:'package main\nimport("encoding/json";"fmt";"os")\nfunc main(){var a []int;json.NewDecoder(os.Stdin).Decode(&a);s:=0;for _,v:=range a{s+=v};fmt.Println(s)}',stdin:'[10,12,20]'};
export const badSource=(language)=>language==='javascript'?'throw new Error("consumer failure")':language==='python'?'x = ;':language==='csharp'?'Console.WriteLine(unknown);':'package main\nfunc main(){missing()}';
export const loopSource=(language)=>language==='javascript'?'console.log("Running");while(true){}':language==='python'?'print("Running",flush=True)\nwhile True: pass':language==='csharp'?'Console.WriteLine("Running");while(true){}':'package main\nimport("fmt";"time")\nfunc main(){fmt.Println("Running");time.Sleep(time.Hour)}';
export async function exerciseConsumer(page,choice,cleanup) {
 await page.waitForFunction(()=>document.documentElement.dataset.consumerReady==='true');
 await page.locator('#runner').selectOption(choice.id);
 assert.equal(await page.locator('#source').inputValue(),'');assert.equal(await page.locator('#stdin').inputValue(),'');
 const pane=page.locator('.try-pane');const observations=[];
 async function execute(mode,source,stdin,outcome){
  await page.locator('#source').fill(source);await page.locator('#stdin').fill(stdin);const start=performance.now();
  if(mode==='api'){await page.locator('#programmatic').click();await page.locator('#api-status').getByText('succeeded',{exact:true}).waitFor();}
  else{await pane.getByRole('button',{name:'Run',exact:true}).click();await pane.getByRole('status').getByText(outcome,{exact:true}).waitFor();}
  const result=JSON.parse(await(mode==='api'?page.locator('#api-result'):pane.locator('.try-pane__result')).textContent());assert.equal(result.outcome,outcome,choice.id+': '+JSON.stringify(result));await cleanup();return {result,observedMs:performance.now()-start};
 }
 for(const mode of ['api','pane']){
  const first=await execute(mode,choice.source,choice.stdin,'completed');assert.equal(first.result.stdout,'42\n');
  const repeat=await execute(mode,choice.source,choice.stdin,'completed');assert.equal(repeat.result.stdout,'42\n');
  observations.push({mode,firstMs:first.observedMs,repeatMs:repeat.observedMs,cacheScope:'first/repeated action in one fresh context; fresh runtime/worker or container each run; HTTP/engine caching is not inferred from time'});
  const error=await execute(mode,badSource(choice.language),'',choice.mode==='browser'&&['csharp','python'].includes(choice.language)?'compilation-error':'script-error');assert(error.result.diagnostics.length||error.result.stderr);
 }
 const source=loopSource(choice.language);await page.locator('#source').fill(source);await page.locator('#stdin').fill('retain');
 await page.locator('#programmatic').click();
 if(choice.mode==='browser'&&choice.language==='csharp')await page.locator('#api-output').getByText('Execution started.',{exact:false}).waitFor();
 else await page.locator('#api-output').getByText('Running',{exact:false}).waitFor();
 await page.locator('#cancel-api').click();await page.locator('#api-status').getByText('cancelled',{exact:true}).waitFor();await cleanup();
 assert.equal(await page.locator('#source').inputValue(),source);assert.equal(await page.locator('#stdin').inputValue(),'retain');
 const recovered=await execute('api',choice.source,choice.stdin,'completed');assert.equal(recovered.result.stdout,'42\n');
 // Removing/navigating the host must also stop active work, not just completed runs.
 await page.locator('#source').fill(source);await pane.getByRole('button',{name:'Run',exact:true}).click();
 await pane.locator('.try-pane__output').getByText(choice.mode==='browser'&&choice.language==='csharp'?'Execution started.':'Running',{exact:false}).waitFor();
 await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.consumerReady==='true');await cleanup();
 await page.locator('#runner').selectOption(choice.id);
 const afterDispose=await execute('api',choice.source,choice.stdin,'completed');assert.equal(afterDispose.result.stdout,'42\n');
 return {id:choice.id,language:choice.language,environment:choice.mode,observations,checks:{api:true,pane:true,editedSource:true,presetInput:true,errors:true,cancel:true,recovery:true,cleanup:true,dispose:true},limitations:['Desktop Chromium viewport is not phone/Safari acceptance.','First/repeat observations are not controlled performance guarantees.']};
}
