import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCSharpLocalAdapter } from '../src/adapters/csharp-local.mjs';
import { createCSharpScriptAdapter } from '../dist/src/adapters/csharp.js';

test('C# browser configuration and UTF-16 preflight reject invalid requests before DOM access', async()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'location');
  Object.defineProperty(globalThis,'location',{configurable:true,value:{origin:'https://app.example'}});
  try {
    assert.throws(()=>createCSharpScriptAdapter(new URL('https://app.example/frame')),/separate/);
    assert.throws(()=>createCSharpScriptAdapter(new URL('https://user:pass@runner.example/frame')),/credential/);
    const adapter=createCSharpScriptAdapter(new URL('https://runner.example/frame'));
    const context={id:1,signal:new AbortController().signal,emit(){}};
    assert.equal((await adapter.run({language:'python',source:''},context)).outcome,'unsupported');
    assert.equal((await adapter.run({language:'csharp',source:'😀'.repeat(4097)},context)).outcome,'invalid-request');
    assert.equal((await adapter.run({language:'csharp',source:'',stdin:'x'.repeat(4097)},context)).outcome,'invalid-request');
  } finally { if(old)Object.defineProperty(globalThis,'location',old);else delete globalThis.location; }
});
test('local C# completion channel distinguishes guest-selected exit codes from runner limits',async()=>{
  const root=await mkdtemp(join(tmpdir(),'trypane-cli-protocol-'));
  try {
    const path=join(root,'cli.mjs');
    await writeFile(path,`import {readFile} from 'node:fs/promises';
const source=await readFile(process.argv[2],'utf8');
console.log('result');
await new Promise(resolve=>process.send({kind:'trypane-local-result-v1',code:124,outcome:source==='limit'?'timed-out':'script-error'},resolve));
process.disconnect();process.exitCode=124;`);
    const adapter=createCSharpLocalAdapter({runnerPath:path});
    const context={id:1,signal:new AbortController().signal,emit(){}};
    let result=await adapter.run({language:'csharp',source:'guest'},context);
    assert.equal(result.outcome,'script-error');assert.equal(result.exitCode,124);
    result=await adapter.run({language:'csharp',source:'limit'},context);assert.equal(result.outcome,'timed-out');
    assert.equal((await adapter.run({language:'csharp',source:'é'.repeat(16385)},context)).outcome,'invalid-request');
  }finally{await rm(root,{recursive:true,force:true});}
});
