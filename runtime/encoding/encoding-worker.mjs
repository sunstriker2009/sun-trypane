// Fixed operations only: never evaluate a host-provided string as source.
const operations = new Set(['url-component', 'base64-utf8', 'json-string']);
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

async function load(platform) {
  switch (platform) {
    case 'javascript': return (await import('./javascript.mjs')).encodeJavaScript;
    case 'csharp': {
      const { dotnet } = await import('./csharp/_framework/dotnet.js');
      const { getAssemblyExports, getConfig } = await dotnet.create();
      const { EncodingRunner } = await getAssemblyExports(getConfig().mainAssemblyName);
      return EncodingRunner.Run;
    }
    case 'python': {
      const runtime = new URL('./_python/314.0.8/', import.meta.url);
      const { loadPyodide } = await import(new URL('pyodide.mjs', runtime));
      const python = await loadPyodide({ indexURL: runtime.href });
      const response = await fetch(new URL('./operation.py', import.meta.url));
      if (!response.ok) throw new Error('Could not load the fixed Python Encoding operation.');
      return python.runPython(await response.text());
    }
    case 'go': {
      await import('./go/wasm_exec.js');
      const go = new globalThis.Go();
      const response = await fetch(new URL('./go/encoding.wasm', import.meta.url));
      if (!response.ok) throw new Error('Could not load the Go Encoding runtime.');
      const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), go.importObject);
      return new Promise((resolve, reject) => {
        globalThis.tryPaneGoEncodingReady = resolve;
        go.run(instance).then(() => reject(new Error('The Go Encoding runtime exited.')), reject);
      }).finally(() => { delete globalThis.tryPaneGoEncodingReady; });
    }
    default: throw new Error('Unknown Encoding platform.');
  }
}

try {
  const run = await load(new URL(self.location.href).searchParams.get('platform'));
  self.addEventListener('message', ({ data }) => {
    if (!Number.isSafeInteger(data?.id)) return;
    const { id, operation, text } = data;
    let result;
    try {
      if (!operations.has(operation) || typeof text !== 'string') result = { status: 'invalid' };
      else if (text.length > 10000) result = { status: 'limit' };
      else {
        const output = run(operation, decoder.decode(encoder.encode(text)));
        result = typeof output !== 'string' ? { status: 'invalid' }
          : encoder.encode(output).length > 196608 ? { status: 'limit' }
          : { status: 'ok', output };
      }
    } catch { result = { status: 'error' }; }
    self.postMessage({ id, result });
  });
  self.postMessage({ status: 'ready' });
} catch {
  self.postMessage({ status: 'load-error' });
}
