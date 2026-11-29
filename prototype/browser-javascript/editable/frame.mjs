const appOrigin = document.querySelector('meta[name="app-origin"]').content;
const encoder = new TextEncoder();

function connect(event) {
  if (parent === window || event.source !== parent || event.origin !== appOrigin ||
      event.data?.type !== 'trypane-js-editable-v1' || event.ports.length !== 1) return;
  window.removeEventListener('message', connect);
  const port = event.ports[0];
  const request = event.data;
  if (typeof request.source !== 'string' || encoder.encode(request.source).length > 8192 || typeof request.stdin !== 'string' || encoder.encode(request.stdin).length > 4096 ||
      Object.keys(request).some(key => !['type', 'source', 'stdin'].includes(key))) {
    port.postMessage({ kind: 'error', message: 'Use at most 8 KiB of source and 4 KiB of preset input.' });
    port.close(); return;
  }
  const worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
  let ended = false, started = false, bytes = 0, entries = 0;
  let timer = setTimeout(() => finish({ kind: 'error', message: 'JavaScript runner startup timed out.' }), 15000);
  function stop() {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    worker.terminate();
    port.close();
    window.removeEventListener('pagehide', stop);
  }
  function finish(message) { if (!ended) { port.postMessage(message); stop(); } }
  port.onmessage = ({ data }) => { if (data?.kind === 'cancel') stop(); };
  window.addEventListener('pagehide', stop, { once: true });
  worker.onerror = () => finish({ kind: 'error', message: 'JavaScript worker failed.' });
  worker.onmessageerror = () => finish({ kind: 'error', message: 'Unreadable worker message.' });
  worker.onmessage = ({ data }) => {
    if (ended) return;
    if (data?.kind === 'ready' && !started) {
      started = true;
      // This deadline is outside the worker, so an infinite loop cannot block it.
      clearTimeout(timer);
      timer = setTimeout(() => finish({ kind: 'error', message: 'JavaScript execution timed out.' }), 5000);
      port.postMessage({ kind: 'entered' });
      worker.postMessage({ source: request.source, stdin: request.stdin });
    } else if (data?.kind === 'entered') {
      // Readiness is already acknowledged through the private port.
    } else if (data?.kind === 'output' && ['stdout', 'stderr'].includes(data.stream) && typeof data.text === 'string' && data.text.length <= 512) {
      bytes += encoder.encode(data.text).length; entries++;
      if (bytes > 16384 || entries > 100) { finish({ kind: 'error', message: 'Worker output exceeded its bounds.' }); return; }
      port.postMessage(data);
    } else if (data?.kind === 'result') {
      let parentBlocked = false;
      try { void parent.document.documentElement; } catch { parentBlocked = true; }
      finish({ ...data, parentBlocked, appStorageSeparated: localStorage.getItem('trypane-app-marker') === null });
    } else finish({ kind: 'error', message: 'Invalid worker message.' });
  };
}
window.addEventListener('message', connect);
