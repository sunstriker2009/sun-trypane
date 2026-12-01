import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createPythonScriptAdapter} from '../dist/src/adapters/python.js';
import {capPythonMemory} from '../prototype/browser-python/editable/memory.mjs';

test('Python memory derivative enforces its advertised Wasm maximum and rejects changed layouts',()=>{
  const bytes=Uint8Array.from([0,97,115,109,1,0,0,0,5,7,1,1,224,3,128,128,4,7,7,1,3,109,101,109,2,0]);
  const capped=capPythonMemory(bytes);
  const instance=new WebAssembly.Instance(new WebAssembly.Module(capped));
  assert.equal(instance.exports.mem.buffer.byteLength,480*65536);
  assert.throws(()=>instance.exports.mem.grow(4096-480+1),RangeError);
  assert.throws(()=>capPythonMemory(capped),/Unexpected pinned/);
  assert.throws(()=>capPythonMemory(bytes,479),/Unexpected pinned/);
  assert.throws(()=>capPythonMemory(bytes.slice(0,16)),/Invalid Wasm/);
});
test('Python browser configuration and UTF-8 requests reject before fetching or creating a frame',async()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'location');
  Object.defineProperty(globalThis,'location',{configurable:true,value:{origin:'https://app.example'}});
  try {
    for(const url of ['https://app.example/frame.html','https://user:pass@runtime.example/frame.html','http://runtime.example/frame.html','https://runtime.example/frame.html?token=abc'])assert.throws(()=>createPythonScriptAdapter(new URL(url)),/separate credential-free/);
    const adapter=createPythonScriptAdapter(new URL('https://runtime.example/frame.html'));
    const context={id:1,signal:new AbortController().signal,emit(){}};
    assert.equal((await adapter.run({language:'csharp',source:''},context)).outcome,'unsupported');
    assert.equal((await adapter.run({language:'python',source:'é'.repeat(4097)},context)).outcome,'invalid-request');
    assert.equal((await adapter.run({language:'python',source:'',stdin:'😀'.repeat(1025)},context)).outcome,'invalid-request');
  }finally{if(old)Object.defineProperty(globalThis,'location',old);else delete globalThis.location;}
});
