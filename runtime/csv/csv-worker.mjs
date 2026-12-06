// Fixed CSV parsing. A recipe is a catalog example, not an execution mode.
const encoder = new TextEncoder();

async function load(platform) {
  switch (platform) {
    case 'javascript': {
      const { parseCsv } = await import('./parser.mjs');
      return text => {
        try { return parseCsv(text); }
        catch (error) { if (error instanceof SyntaxError) return null; throw error; }
      };
    }
    case 'csharp': {
      const { dotnet } = await import('./csharp/_framework/dotnet.js');
      const { getAssemblyExports, getConfig } = await dotnet.create();
      const { CsvRunner } = await getAssemblyExports(getConfig().mainAssemblyName);
      return text => JSON.parse(CsvRunner.Run(text));
    }
    case 'python': {
      const runtime = new URL('./_python/314.0.8/', import.meta.url);
      const { loadPyodide } = await import(new URL('pyodide.mjs', runtime));
      const python = await loadPyodide({ indexURL: runtime.href });
      const response = await fetch(new URL('./operation.py', import.meta.url));
      if (!response.ok) throw new Error('Could not load the fixed Python CSV operation.');
      const run = python.runPython(await response.text());
      return text => JSON.parse(run(text));
    }
    case 'go': {
      await import('./go/wasm_exec.js');
      const go = new globalThis.Go();
      const response = await fetch(new URL('./go/csv.wasm', import.meta.url));
      if (!response.ok) throw new Error('Could not load the Go CSV runtime.');
      const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), go.importObject);
      const run = await new Promise((resolve, reject) => {
        globalThis.tryPaneGoCsvReady = resolve;
        go.run(instance).then(() => reject(new Error('The Go CSV runtime exited.')), reject);
      }).finally(() => { delete globalThis.tryPaneGoCsvReady; });
      return text => JSON.parse(run(text));
    }
    default: throw new Error('Unknown CSV platform.');
  }
}

try {
  const run = await load(new URL(self.location.href).searchParams.get('platform'));
  self.addEventListener('message', ({ data }) => {
    if (!Number.isSafeInteger(data?.id)) return;
    const { id, operation, text } = data;
    let result;
    try {
      if (operation !== 'parse-csv' || typeof text !== 'string') result = { status: 'invalid' };
      else if (text.length > 10000) result = { status: 'limit' };
      else {
        const rows = run(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
        if (rows === null) result = { status: 'invalid' };
        else {
          const output = JSON.stringify(rows, null, 2);
          result = encoder.encode(output).length > 196608 ? { status: 'limit' } : { status: 'ok', output };
        }
      }
    } catch { result = { status: 'error' }; }
    self.postMessage({ id, result });
  });
  self.postMessage({ status: 'ready' });
} catch {
  self.postMessage({ status: 'load-error' });
}
