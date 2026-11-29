import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core';
import RELEASE_SYNC from '@jitl/quickjs-wasmfile-release-sync';
import { executeGuest } from './engine.mjs';

try {
  const response = await fetch(new URL('./quickjs.wasm', import.meta.url), { credentials: 'omit' });
  if (!response.ok) throw new Error('Missing QuickJS runtime.');
  const QuickJS = await newQuickJSWASMModuleFromVariant(newVariant(RELEASE_SYNC, { wasmBinary: await response.arrayBuffer() }));
  self.addEventListener('message', ({ data }) => {
    try {
      const encoder = new TextEncoder();
      if (typeof data?.source !== 'string' || encoder.encode(data.source).length > 8192 ||
          typeof data?.stdin !== 'string' || encoder.encode(data.stdin).length > 4096) throw new Error('Invalid guest inputs.');
      self.postMessage({ kind: 'entered' });
      const result = executeGuest(QuickJS, data, output => self.postMessage(output));
      self.postMessage({ kind: 'result', result });
    } catch {
      self.postMessage({ kind: 'error', message: 'The JavaScript VM could not complete the run.' });
    }
  }, { once: true });
  self.postMessage({ kind: 'ready' });
} catch {
  self.postMessage({ kind: 'error', message: 'The JavaScript VM could not load.' });
}
