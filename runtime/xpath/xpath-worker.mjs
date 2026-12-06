import { checkXPathInput, limitXPathResult } from './protocol.mjs';

async function load(platform) {
  if (platform === 'csharp') {
    const { dotnet } = await import('./csharp/_framework/dotnet.js');
    const { getAssemblyExports, getConfig } = await dotnet.create();
    const { XPathRunner } = await getAssemblyExports(getConfig().mainAssemblyName);
    return XPathRunner.Run;
  }
  if (platform !== 'python') throw new Error('Unknown XPath worker platform.');
  const runtime = new URL('./_python/314.0.8/', import.meta.url);
  const { loadPyodide } = await import(new URL('pyodide.mjs', runtime));
  const python = await loadPyodide({ indexURL: runtime.href });
  const wheel = new URL('./_python/lxml-6.1.3-cp314-cp314-pyemscripten_2026_0_wasm32.whl', import.meta.url);
  const response = await fetch(new URL('./operation.py', import.meta.url));
  if (!response.ok) throw new Error('Could not load the fixed Python XPath operation.');
  await python.loadPackage(wheel.href);
  return python.runPython(await response.text());
}

try {
  const run = await load(new URL(self.location.href).searchParams.get('platform'));
  self.addEventListener('message', ({ data }) => {
    if (!Number.isSafeInteger(data?.id)) return;
    const { id, operation, text } = data;
    let result;
    try {
      if (operation !== 'xpath' || typeof text !== 'string') result = { status: 'invalid' };
      else if (text.length > 150_000) result = { status: 'limit' };
      else {
        const checked = checkXPathInput(JSON.parse(text));
        let xpathResult = checked;
        if (checked.value) {
          const { xml, query, namespaces } = checked.value;
          xpathResult = limitXPathResult(JSON.parse(run(xml, query, JSON.stringify(namespaces))));
        }
        result = { status: 'ok', output: JSON.stringify(xpathResult) };
      }
    } catch { result = { status: 'error' }; }
    self.postMessage({ id, result });
  });
  self.postMessage({ status: 'ready' });
} catch { self.postMessage({ status: 'load-error' }); }
