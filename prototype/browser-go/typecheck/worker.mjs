// Preload assets, then check once in a disposable worker.
import '../../../dist/browser-go-typecheck/wasm_exec.js';

try {
  const go = new self.Go();
  const response = await fetch(new URL('../../../dist/browser-go-typecheck/typecheck.wasm', import.meta.url));
  if (!response.ok) throw new Error('Could not load the type checker.');
  const { instance } = await WebAssembly.instantiateStreaming(response, go.importObject);
  self.addEventListener('message', async ({ data }) => {
    try {
      if (typeof data?.source !== 'string') throw new Error('Expected Go source.');
      self.trypaneInput = data.source;
      await go.run(instance);
      self.postMessage({ result: self.trypaneResult });
    } catch {
      self.postMessage({ failure: 'The Go type checker could not complete the run.' });
    }
  }, { once: true });
  const timing = performance.getEntriesByName(response.url).at(-1);
  self.postMessage({ ready: true, wasmTransfer: {
    encodedBytes: timing?.encodedBodySize > 0 ? timing.encodedBodySize : null,
    decodedBytes: timing?.decodedBodySize > 0 ? timing.decodedBodySize : null,
    transferBytes: timing?.transferSize > 0 ? timing.transferSize : null,
  } });
} catch {
  self.postMessage({ failure: 'The Go type checker could not load.' });
}
