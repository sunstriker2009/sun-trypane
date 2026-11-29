const encoder = new TextEncoder();
const limit = 16 * 1024;

self.addEventListener('message', async ({ data }) => {
  const streams = { stdout: '', stderr: '' };
  let bytes = 0, entries = 0, truncated = false;
  const stopped = {};
  function write(stream, value) {
    const text = String(value) + '\n';
    let chunk = '';
    const flush = () => {
      if (!chunk) return;
      if (entries === 100) { truncated = true; throw stopped; }
      entries++;
      streams[stream] += chunk;
      self.postMessage({ kind: 'output', stream, text: chunk });
      chunk = '';
    };
    for (const character of text) {
      const size = encoder.encode(character).length;
      if (bytes + size > limit) { flush(); truncated = true; throw stopped; }
      if (chunk.length + character.length > 512) flush();
      bytes += size;
      chunk += character;
    }
    flush();
  }
  let exitCode = 0, boundary;
  self.postMessage({ kind: 'entered' });
  try {
    switch (data.caseName) {
      case 'console':
        write('stdout', 'Hello, ' + data.stdin);
        write('stderr', 'Fixed stderr');
        exitCode = 7;
        break;
      case 'error': throw new Error('Fixed JavaScript error');
      case 'timeout':
      case 'cancel':
        write('stdout', 'Running');
        for (;;) {} // Only the owning frame/host can stop this worker.
      case 'output': write('stdout', 'é😀'.repeat(20000)); break;
      case 'boundary': {
        let fetchBlocked = false, sameOriginFetchBlocked = false, nestedWorkerBlocked = false;
        try { await fetch(data.appOrigin + '/boundary-probe', { credentials: 'omit' }); }
        catch { fetchBlocked = true; }
        try { await fetch(new URL('./network-probe', import.meta.url), { credentials: 'omit' }); }
        catch { sameOriginFetchBlocked = true; }
        nestedWorkerBlocked = await new Promise(resolve => {
          let child, timer;
          const done = blocked => { clearTimeout(timer); child?.terminate(); resolve(blocked); };
          try {
            child = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
            child.onerror = event => { event.preventDefault(); done(true); };
            child.onmessage = () => done(false);
            timer = setTimeout(() => done(false), 500);
          } catch { done(true); }
        });
        boundary = {
          fetchBlocked, sameOriginFetchBlocked, nestedWorkerBlocked,
          documentUnavailable: typeof document === 'undefined',
          originSeparated: location.origin !== data.appOrigin,
        };
        write('stdout', 'Boundary probe complete');
        break;
      }
      default: throw new Error('Unknown fixed case.');
    }
  } catch (error) {
    exitCode = error === stopped ? 125 : 1;
    if (error !== stopped) {
      try { write('stderr', error instanceof Error ? error.message : 'Fixed probe failed'); }
      catch { truncated = true; }
    }
  }
  self.postMessage({ kind: 'result', result: { ...streams, exitCode, truncated, boundary } });
}, { once: true });
self.postMessage({ kind: 'ready' });
