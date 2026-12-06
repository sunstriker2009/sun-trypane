import assert from 'node:assert/strict';
import test from 'node:test';
import { createTextOperationRunner } from '../dist/src/index.js';
import { encodeJavaScript } from '../runtime/encoding/javascript.mjs';

class WorkerFixture extends EventTarget {
  static instances = [];
  stopped = false;
  constructor(url, options) {
    super();
    assert.equal(options.type, 'module');
    assert.match(url.pathname, /encoding-worker\.mjs$/);
    WorkerFixture.instances.push(this);
    queueMicrotask(() => this.deliver({ status: 'ready' }));
  }
  deliver(data) { this.dispatchEvent(new MessageEvent('message', { data })); }
  terminate() { this.stopped = true; }
  postMessage({ id, operation, text }) {
    if (operation === 'hold') return;
    this.deliver({ id: id + 1, result: { status: 'invalid' } });
    const output = encodeJavaScript(operation, text);
    this.deliver({ id, result: output === null ? { status: 'invalid' } : { status: 'ok', output } });
  }
}

test('fixed text worker preserves Unicode, reuses workers and cancels without stale output', async () => {
  globalThis.Worker = WorkerFixture;
  const run = createTextOperationRunner(new URL('https://example.test/encoding-worker.mjs'));
  assert.deepEqual(await run('base64-utf8', '\uFEFFhello'), { status: 'ok', output: 'Base64: 77u/aGVsbG8=\nDecoded: \uFEFFhello' });
  assert.deepEqual(await run('url-component', "a!()'*~"), { status: 'ok', output: 'a%21%28%29%27%2A~' });
  assert.deepEqual(await run('unknown', 'café'), { status: 'invalid' });
  assert.equal(WorkerFixture.instances.length, 1);
  const abort = new AbortController();
  const pending = run('hold', '', abort.signal);
  await Promise.resolve();
  abort.abort();
  assert.deepEqual(await pending, { status: 'canceled' });
  assert.equal(WorkerFixture.instances[0].stopped, true);
  const recovered = await run('json-string', '🙂');
  assert.deepEqual(recovered, { status: 'ok', output: '"🙂"' });
  assert.equal(WorkerFixture.instances.length, 2);
});

test('fixed JavaScript operations preserve an empty input and round-trip text as data', () => {
  assert.equal(encodeJavaScript('url-component', ''), '');
  assert.equal(encodeJavaScript('base64-utf8', ''), 'Base64: \nDecoded: ');
  const input = 'x\n"y"\\\t';
  assert.equal(JSON.parse(encodeJavaScript('json-string', input)), input);
});
