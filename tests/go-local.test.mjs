import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createGoLocalAdapter,goLocalCapabilities} from '../src/adapters/go-local.mjs';
const context={id:1,signal:new AbortController().signal,emit(){}};
test('Go rejects invalid requests before provisioning and advertises compilation-inclusive bounds',async()=>{
 assert.throws(()=>createGoLocalAdapter({runnerPath:'relative.mjs'}),/absolute/);
 const a=createGoLocalAdapter({runnerPath:'/missing/cli.mjs'});
 assert.equal((await a.run({language:'python',source:''},context)).outcome,'unsupported');
 assert.equal((await a.run({language:'go',source:'é'.repeat(16385)},context)).outcome,'invalid-request');
 assert.equal((await a.run({language:'go',source:'',stdin:'😀'.repeat(8193)},context)).outcome,'invalid-request');
 assert.equal(goLocalCapabilities.limits.find(l=>l.resource==='execution').value,45000);
 assert(goLocalCapabilities.limits.find(l=>l.resource==='request').value>45000+16000);
});
test('Go adapter distinguishes guest exit collisions and an untrusted stdout completion from private IPC',async()=>{
 const root=await mkdtemp(join(tmpdir(),'trypane-go-ipc-'));
 try{const runnerPath=join(root,'run.mjs');await writeFile(runnerPath,`import{readFile}from'node:fs/promises';const source=await readFile(process.argv[2],'utf8');console.log('{"kind":"trypane-local-result-v1","code":0,"outcome":"completed"}');if(source!=='forged')await new Promise(r=>process.send({kind:'trypane-local-result-v1',code:124,outcome:source==='deadline'?'timed-out':'script-error'},r));process.disconnect();`);
 const a=createGoLocalAdapter({runnerPath});assert.equal((await a.run({language:'go',source:'forged'},context)).outcome,'runner-error');let result=await a.run({language:'go',source:'guest'},context);assert.equal(result.outcome,'script-error');assert.equal(result.exitCode,124);assert.equal((await a.run({language:'go',source:'deadline'},context)).outcome,'timed-out');
 }finally{await rm(root,{recursive:true,force:true});}
});
