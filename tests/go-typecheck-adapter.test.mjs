import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GoTypeCheckAdapter } from '../dist/prototype/browser-go/typecheck/adapter.js';

function setup(deadlines) {
  const workers = [];
  const adapter = new GoTypeCheckAdapter(new URL('https://example.test/worker.mjs'), () => {
    const worker = { terminated: false, messages: [], postMessage(data) { this.messages.push(data); }, terminate() { this.terminated = true; }, respond(data) { this.onmessage?.({ data }); } };
    workers.push(worker);
    return worker;
  }, deadlines);
  const controller = new AbortController();
  return { adapter, workers, controller, context: { id: 1, signal: controller.signal, emit() {} } };
}
const valid = { diagnostics: [], truncated: false };

test('type checker waits for readiness, checks source, then releases the worker', async () => {
  const { adapter, workers, context } = setup();
  const load = adapter.load(context);
  assert.deepEqual(workers[0].messages, []);
  workers[0].respond({ ready: true, wasmTransfer: { encodedBytes: 3000, decodedBytes: 10000, transferBytes: 0 } });
  await load;
  assert.deepEqual(adapter.wasmTransfer, { encodedBytes: 3000, decodedBytes: 10000, transferBytes: null });
  const run = adapter.run('package main', context);
  assert.deepEqual(workers[0].messages, [{ source: 'package main' }]);
  workers[0].respond({ result: valid });
  assert.deepEqual(await run, valid);
  assert.equal(workers[0].terminated, true);
});

test('cancel loading or checking and suppress late results on a fresh run', async () => {
  for (const duringRun of [false, true]) {
    const { adapter, workers, controller, context } = setup();
    let pending = adapter.load(context);
    if (duringRun) { workers[0].respond({ ready: true }); await pending; pending = adapter.run('package main', context); }
    const late = workers[0].onmessage;
    controller.abort();
    await assert.rejects(pending, /cancelled/);
    assert.equal(workers[0].terminated, true);
    const retry = { id: 2, signal: new AbortController().signal, emit() {} };
    const loaded = adapter.load(retry);
    late({ data: { result: valid } });
    workers[1].respond({ ready: true }); await loaded;
    const run = adapter.run('package main', retry);
    workers[1].respond({ result: valid });
    assert.deepEqual(await run, valid);
  }
});

test('loading and checking deadlines terminate the worker and allow retry', async () => {
  for (const duringRun of [false, true]) {
    const { adapter, workers, context } = setup({ loadMs: 10, checkMs: 10 });
    let pending = adapter.load(context);
    if (duringRun) { workers[0].respond({ ready: true }); await pending; pending = adapter.run('package main', context); }
    await assert.rejects(pending, /too long|exceeded/);
    assert.equal(workers[0].terminated, true);
    const retry = adapter.load(context);
    workers[1].respond({ ready: true }); await retry;
    adapter.dispose();
    assert.equal(workers[1].terminated, true);
  }
});

test('worker failures and malformed or oversized diagnostics release resources', async () => {
  for (const data of [
    { result: { ...valid, diagnostics: [{ line: -1, column: 1, message: 'bad' }] } },
    { result: { ...valid, diagnostics: Array(21).fill({ line: 1, column: 1, message: 'bad' }) } },
    { result: { ...valid, diagnostics: [{ line: 1, column: 1, message: 'x'.repeat(513) }] } },
    { result: { failure: 'Checker failed' } },
  ]) {
    const { adapter, workers, context } = setup();
    const loaded = adapter.load(context); workers[0].respond({ ready: true }); await loaded;
    const run = adapter.run('package main', context); workers[0].respond(data);
    await assert.rejects(run, /invalid result|Checker failed/);
    assert.equal(workers[0].terminated, true);
  }
});

test('source byte cap rejects before sending to the worker; dispose cancels loading', async () => {
  const { adapter, workers, context } = setup();
  const loaded = adapter.load(context); workers[0].respond({ ready: true }); await loaded;
  await assert.rejects(adapter.run('é'.repeat(4097), context), /8 KiB/);
  assert.deepEqual(workers[0].messages, []);
  assert.equal(workers[0].terminated, true);
  const loading = adapter.load(context); adapter.dispose();
  await assert.rejects(loading, /disposed/);
  assert.equal(workers[1].terminated, true);
});
