import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import RELEASE_SYNC from '@jitl/quickjs-wasmfile-release-sync';
import { executeGuest } from '../prototype/browser-javascript/editable/engine.mjs';

const QuickJS = await newQuickJSWASMModuleFromVariant(RELEASE_SYNC);
const run = (source, stdin = '', limits = {}) => executeGuest(QuickJS, { source, stdin }, () => {}, limits);
test('guest console, UTF-8 preset input, EOF and fresh globals', () => {
  const result = run('console.log(readLine()); console.log(readAll()); console.log(readLine()); console.error("Done"); globalThis.x=1;', 'élan\n東京');
  assert.equal(result.exitCode, 0); assert.equal(result.stdout, 'élan\n東京\nnull\n'); assert.equal(result.stderr, 'Done\n');
  assert.equal(run('console.log(typeof x)').stdout, 'undefined\n');
  assert.equal(run('console.log(true, false, null, 42)').stdout, 'true false null 42\n');
});
test('guest code and function constructors cannot access browser or Node capabilities', () => {
  const result = run('console.log(typeof self, typeof postMessage, typeof fetch, typeof document, typeof Worker, typeof require, typeof process, typeof setTimeout); console.log(console.log.constructor("return typeof fetch")());');
  assert.equal(result.exitCode, 0); assert.equal(result.stdout, 'undefined undefined undefined undefined undefined undefined undefined undefined\nundefined\n');
});
test('syntax and runtime diagnostics identify the guest file without evaluating object getters', () => {
  const syntax = run('const value = ;'); assert.equal(syntax.exitCode, 1); assert.match(syntax.stderr, /main\.js|expect|syntax/i);
  const runtime = run('throw new Error("guest failure")'); assert.equal(runtime.exitCode, 1); assert.match(runtime.stderr, /guest failure/);
  const getter = run('console.log({toString(){throw Error("must not call")}}); throw {get message(){while(true){}}};');
  assert.equal(getter.exitCode, 1); assert.equal(getter.stdout, '[object]\n'); assert.doesNotMatch(getter.stderr, /must not call/);
});
test('CPU interrupt and output cap cannot be bypassed by guest catch loops', () => {
  assert.equal(run('while(true){}', '', { executionMs: 30 }).exitCode, 124);
  assert.equal(run('throw new Proxy({}, {getOwnPropertyDescriptor(){while(true){}}})', '', { executionMs: 30 }).exitCode, 124);
  const output = run('for(;;){try{console.log("é😀".repeat(1000));}catch{}}', '', { executionMs: 100 });
  assert.equal(output.exitCode, 125); assert.equal(output.truncated, true); assert.ok(Buffer.byteLength(output.stdout + output.stderr) <= 16384);
  assert.equal(run('console.log("Ready")').stdout, 'Ready\n');
});
test('QuickJS allocator limit fails a large allocation and permits a fresh VM', () => {
  const memory = run('const data = new ArrayBuffer(32 * 1024 * 1024);', '', { memoryBytes: 4 * 1024 * 1024 });
  assert.equal(memory.exitCode, 1); assert.match(memory.stderr, /memory|resource/i);
  const stack = run('function f(){return 1+f()} f();');
  assert.equal(stack.exitCode, 1); assert.match(stack.stderr, /stack|overflow|recursion/i);
  assert.equal(run('console.log(2+3)').stdout, '5\n');
});
test('queued asynchronous work is rejected instead of silently executed', () => {
  const result = run('Promise.resolve().then(()=>console.log("late"))');
  assert.equal(result.exitCode, 1); assert.match(result.stderr, /Asynchronous jobs/); assert.equal(result.stdout, '');
});
