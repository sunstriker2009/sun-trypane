import assert from 'node:assert/strict';
import test from 'node:test';
import { createJavaScriptScriptAdapter, javaScriptCapabilities } from '../dist/src/adapters/javascript-script.js';

test('script adapter advertises immutable, scoped capabilities and rejects unsupported input before DOM access', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: 'https://app.example' } });
  try {
    const adapter = createJavaScriptScriptAdapter(new URL('https://runner.example/frame.html'));
    const context = { id: 1, signal: new AbortController().signal, emit() {} };
    assert.equal(adapter.capabilities.kind, 'script');
    assert.equal(adapter.capabilities.language, 'javascript');
    assert.equal(adapter.capabilities.environment, 'browser');
    assert.throws(() => javaScriptCapabilities.limits[0].value = 1, TypeError);
    for (const [request, outcome] of [
      [{ language: 'python', source: 'print(1)' }, 'unsupported'],
      [{ language: 'javascript', source: 'é'.repeat(4097) }, 'invalid-request'],
      [{ language: 'javascript', source: '', stdin: 'é'.repeat(2049) }, 'invalid-request'],
      [{ language: 'javascript', source: '', stdin: 1 }, 'invalid-request'],
    ]) {
      const result = await adapter.run(request, context);
      assert.equal(result.outcome, outcome);
      assert.equal(result.exitCode, null);
      assert.equal(result.stdout, '');
      assert.equal(result.diagnostics[0].phase, 'unknown');
    }
    const abort = new AbortController(); abort.abort();
    await assert.rejects(adapter.run({ language: 'javascript', source: '' }, { ...context, signal: abort.signal }), { name: 'AbortError' });
  } finally {
    if (previous) Object.defineProperty(globalThis, 'location', previous);
    else delete globalThis.location;
  }
});
