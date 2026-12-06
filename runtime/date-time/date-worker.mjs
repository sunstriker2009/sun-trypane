// Fixed operations. Timezone selection and trusted TZif assets come from the host.
const locationUrl = new URL(self.location.href);
const zone = locationUrl.searchParams.get('zone') ?? '';
const zoneName = /^[A-Za-z0-9_+.-]+(?:\/[A-Za-z0-9_+.-]+)*$/;
const dayFirst = /^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/;
const utcInput = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/;

function valid(operation, text) {
  if (typeof text !== 'string') return false;
  if (operation === 'parse-date') return text.length === 10 && dayFirst.test(text) && text.slice(6) !== '0000';
  if (operation !== 'format-date' && operation !== 'utc-to-zone') return false;
  if (text.length !== 20 || !utcInput.test(text) || text.startsWith('0000')) return false;
  return operation !== 'utc-to-zone' || (zone.length <= 100 && zoneName.test(zone) &&
    zone.split('/').every(part => part !== '.' && part !== '..'));
}

let zoneData;
async function readZone() {
  if (zoneData) return zoneData;
  const data = locationUrl.searchParams.get('zoneData');
  if (!data) throw new Error('No timezone data was configured.');
  const url = new URL(data, locationUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== locationUrl.origin ||
      url.username || url.password || !url.pathname.endsWith('.tzif')) {
    throw new Error('Use a same-origin TZif asset.');
  }
  const response = await fetch(url, { redirect: 'error' });
  if (!response.ok) throw new Error('Could not load timezone data.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > 65536 || bytes.length < 44 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'TZif') {
    throw new Error('Invalid timezone data.');
  }
  return zoneData = bytes;
}

async function load(platform) {
  switch (platform) {
    case 'javascript': return (await import('./javascript.mjs')).runDateJavaScript;
    case 'csharp': {
      const { dotnet } = await import('./csharp/_framework/dotnet.js');
      const { getAssemblyExports, getConfig } = await dotnet.create();
      const { DateTimeRunner } = await getAssemblyExports(getConfig().mainAssemblyName);
      return DateTimeRunner.Run;
    }
    case 'python': {
      const runtime = new URL('./_python/314.0.8/', import.meta.url);
      const { loadPyodide } = await import(new URL('pyodide.mjs', runtime));
      const python = await loadPyodide({ indexURL: runtime.href });
      const response = await fetch(new URL('./operation.py', import.meta.url));
      if (!response.ok) throw new Error('Could not load the fixed Python Date & Time operation.');
      const run = python.runPython(await response.text());
      let encoded;
      return async (operation, text, zone) => {
        if (operation === 'utc-to-zone' && !encoded) {
          let binary = '';
          for (const byte of await readZone()) binary += String.fromCharCode(byte);
          encoded = btoa(binary);
        }
        return run(operation, text, zone, encoded ?? '');
      };
    }
    case 'go': {
      await import('./go/wasm_exec.js');
      const go = new globalThis.Go();
      const response = await fetch(new URL('./go/date.wasm', import.meta.url));
      if (!response.ok) throw new Error('Could not load the Go Date & Time runtime.');
      const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), go.importObject);
      const run = await new Promise((resolve, reject) => {
        globalThis.tryPaneGoDateReady = resolve;
        go.run(instance).then(() => reject(new Error('The Go Date & Time runtime exited.')), reject);
      }).finally(() => { delete globalThis.tryPaneGoDateReady; });
      return async (operation, text, zone) => {
        const output = run(operation, text, zone, operation === 'utc-to-zone' ? await readZone() : null);
        if (output?.error) throw new Error('Could not load timezone data.');
        return output;
      };
    }
    default: throw new Error('Unknown Date & Time platform.');
  }
}

try {
  const run = await load(locationUrl.searchParams.get('platform'));
  self.addEventListener('message', async ({ data }) => {
    if (!Number.isSafeInteger(data?.id)) return;
    const { id, operation, text } = data;
    let result;
    try {
      if (!valid(operation, text)) result = { status: 'invalid' };
      else {
        const output = await run(operation, text, zone);
        result = typeof output === 'string' && output.length <= 64 ? { status: 'ok', output } : { status: 'invalid' };
      }
    } catch { result = { status: 'error' }; }
    self.postMessage({ id, result });
  });
  self.postMessage({ status: 'ready' });
} catch { self.postMessage({ status: 'load-error' }); }
