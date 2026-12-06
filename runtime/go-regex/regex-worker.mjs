// Fixed Go regexp worker for TryPane's RegexAdapter protocol.
async function load() {
  await import('./wasm_exec.js');
  const go = new globalThis.Go();
  const response = await fetch(new URL('./regex.wasm', import.meta.url));
  if (!response.ok) throw new Error('Could not load the Go Regex runtime.');
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), go.importObject);
  return new Promise((resolve, reject) => {
    globalThis.tryPaneGoRegexReady = resolve;
    go.run(instance).then(() => reject(new Error('The Go Regex runtime exited.')), reject);
  }).finally(() => { delete globalThis.tryPaneGoRegexReady; });
}

try {
  const run = await load();
  const encoder = new TextEncoder();
  self.addEventListener('message', ({ data }) => {
    if (!Number.isSafeInteger(data?.id)) return;
    const { id, pattern, text, mode } = data;
    let result;
    try {
      if (typeof pattern !== 'string' || typeof text !== 'string' || !['first', 'all', 'validate'].includes(mode)) {
        result = { status: 'error' };
      } else if (pattern.length > 10000 || text.length > 10000 ||
                 encoder.encode(pattern).length > 32768 || encoder.encode(text).length > 32768) {
        result = { status: 'invalid', message: 'Use at most 10,000 characters / 32 KiB UTF-8 per field.' };
      } else {
        result = JSON.parse(run(pattern, text, mode));
      }
    } catch {
      result = { status: 'error' };
    }
    self.postMessage({ id, result });
  });
  self.postMessage({ status: 'ready' });
} catch {
  self.postMessage({ status: 'load-error' });
}
