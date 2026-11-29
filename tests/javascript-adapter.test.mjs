import assert from 'node:assert/strict';
import test from 'node:test';
import { createJavaScriptAdapter } from '../dist/src/adapters/javascript.js';

test('public JavaScript adapter rejects unsafe configuration and invalid editable input before DOM access', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: 'https://app.example' } });
  try {
    for (const url of ['https://app.example/frame.html', 'data:text/html,frame', 'https://user:secret@runner.example/frame.html']) {
      assert.throws(() => createJavaScriptAdapter(new URL(url)), /separate credential-free runner origin/);
    }
    const adapter = createJavaScriptAdapter(new URL('https://runner.example/frame.html'));
    const context = { id: 1, signal: new AbortController().signal, emit() {} };
    assert.throws(() => adapter.run({ stdin: '' }, context), /8 KiB of source/);
    assert.throws(() => adapter.run({ source: 'é'.repeat(4097), stdin: '' }, context), /8 KiB of source/);
    assert.throws(() => adapter.run({ source: 'console.log(1)', stdin: 'é'.repeat(2049) }, context), /4 KiB of preset input/);
    const abort = new AbortController(); abort.abort();
    assert.throws(() => adapter.run({ source: '', stdin: '' }, { ...context, signal: abort.signal }), { name: 'AbortError' });
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'location', descriptor);
    else delete globalThis.location;
  }
});
