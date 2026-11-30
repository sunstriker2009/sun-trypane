try {
  const runtime = new URL('./_python/314.0.8/', import.meta.url);
  const { loadPyodide } = await import(new URL('pyodide.mjs', runtime));
  const python = await loadPyodide({ indexURL: runtime.href });
  const response = await fetch(new URL('./regex.py', import.meta.url));
  if (!response.ok) throw new Error('Could not load the fixed Regex operation.');
  const run = python.runPython(await response.text());
  const encoder = new TextEncoder();
  self.addEventListener('message', ({ data }) => {
    const id = data?.id;
    let result;
    try {
      if (!Number.isSafeInteger(id) || typeof data.pattern !== 'string' || typeof data.text !== 'string' ||
          !['first', 'all', 'validate'].includes(data.mode) || data.pattern.length > 10000 || data.text.length > 10000 ||
          encoder.encode(data.pattern).length > 32768 || encoder.encode(data.text).length > 32768) {
        result = { status: 'invalid', message: 'Use a supported operation and at most 10,000 characters / 32 KiB UTF-8 per field.' };
      } else {
        const json = run(data.pattern, data.text, data.mode);
        result = encoder.encode(json).length > 1048576
          ? { status: 'error' } : JSON.parse(json);
      }
    } catch { result = { status: 'error' }; }
    self.postMessage({ id, result });
  });
  self.postMessage({ status: 'ready' });
} catch { self.postMessage({ status: 'load-error' }); }
