try {
  const { createRegexOperation } = await import('./operation.mjs');
  const run = await createRegexOperation();
  const encoder = new TextEncoder();
  self.addEventListener('message', ({ data }) => {
    if (!Number.isSafeInteger(data?.id)) return;
    let result;
    try {
      result = run(data);
      if (encoder.encode(JSON.stringify(result)).length > 1048576) result = { status: 'error' };
    } catch { result = { status: 'error' }; }
    self.postMessage({ id: data.id, result });
  });
  self.postMessage({ status: 'ready' });
} catch { self.postMessage({ status: 'load-error' }); }
