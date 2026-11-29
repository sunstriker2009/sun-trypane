// The guest sees only QuickJS values and these narrow, synchronous callbacks.
export function executeGuest(QuickJS, { source, stdin }, emit = () => {}, limits = {}) {
  const memoryBytes = limits.memoryBytes ?? 16 * 1024 * 1024;
  const deadline = Date.now() + (limits.executionMs ?? 2000);
  const runtime = QuickJS.newRuntime();
  runtime.setMemoryLimit(memoryBytes);
  runtime.setMaxStackSize(64 * 1024);
  runtime.removeModuleLoader();
  let timedOut = false, truncated = false, bytes = 0, entries = 0;
  runtime.setInterruptHandler(() => {
    timedOut ||= Date.now() > deadline;
    return timedOut || truncated;
  });
  const context = runtime.newContext();
  const streams = { stdout: '', stderr: '' };
  const encoder = new TextEncoder();
  let offset = 0, exitCode = 0, errorDescription, result;
  function write(stream, text) {
    if (truncated) throw new Error('Output limit reached.');
    let chunk = '';
    const flush = () => {
      if (!chunk) return;
      if (entries === 100) { truncated = true; throw new Error('Output limit reached.'); }
      entries++; streams[stream] += chunk;
      emit({ kind: 'output', stream, text: chunk }); chunk = '';
    };
    for (const character of text) {
      const length = encoder.encode(character).length;
      if (bytes + length > 16384) { flush(); truncated = true; throw new Error('Output limit reached.'); }
      if (chunk.length + character.length > 512) flush();
      bytes += length; chunk += character;
    }
    flush();
  }
  const bind = (object, name, implementation) => {
    const fn = context.newFunction(name, implementation);
    try { context.setProp(object, name, fn); } finally { fn.dispose(); }
  };
  try {
    // Capture intrinsics before user code can mutate globals/prototypes. Objects
    // are never dumped into the host or coerced with guest getters/toString.
    errorDescription = context.unwrapResult(context.evalCode(`(() => {
      const get = Object.getOwnPropertyDescriptor, apply = Reflect.apply, slice = String.prototype.slice;
      return error => {
        if (error === null || (typeof error !== 'object' && typeof error !== 'function')) return 'Guest execution failed (resource limit or thrown value).';
        let text = '';
        for (const key of ['name', 'message', 'stack']) {
          const descriptor = get(error, key);
          if (descriptor && typeof descriptor.value === 'string') text += apply(slice, descriptor.value, [0, 512]) + '\\n';
        }
        return text || 'JavaScript execution failed.';
      };
    })()`));
    const consoleObject = context.newObject();
    try {
      for (const [name, stream] of [['log', 'stdout'], ['error', 'stderr']]) {
        bind(consoleObject, name, (...args) => {
          if (truncated) throw new Error('Output limit reached.');
          for (let index = 0; index < Math.min(args.length, 16); index++) {
            const value = args[index];
            const type = context.typeof(value);
            let text;
            if (type === 'string') text = context.getString(value).slice(0, 16385);
            else if (type === 'number') text = String(context.getNumber(value));
            else if (type === 'boolean') text = context.getNumber(value) ? 'true' : 'false';
            else if (type === 'undefined') text = 'undefined';
            else if (context.eq(value, context.null)) text = 'null';
            else text = '[' + type + ']';
            if (index) write(stream, ' ');
            write(stream, text);
          }
          if (args.length > 16) write(stream, ' [more arguments omitted]');
          write(stream, '\n');
        });
      }
      context.setProp(context.global, 'console', consoleObject);
    } finally { consoleObject.dispose(); }
    bind(context.global, 'readLine', () => {
      if (offset >= stdin.length) return context.null;
      const newline = stdin.indexOf('\n', offset);
      const line = stdin.slice(offset, newline < 0 ? stdin.length : newline).replace(/\r$/, '');
      offset = newline < 0 ? stdin.length : newline + 1;
      return context.newString(line);
    });
    bind(context.global, 'readAll', () => { const text = stdin.slice(offset); offset = stdin.length; return context.newString(text); });
    result = context.evalCode(source, 'main.js', { type: 'global', strict: true });
    if (result.error) {
      exitCode = 1;
      let message = 'Guest execution failed (memory, stack or runtime error).';
      const description = context.callFunction(errorDescription, context.undefined, result.error);
      if (description.error) description.error.dispose();
      else { try { message = context.getString(description.value); } finally { description.value.dispose(); } }
      if (!truncated) { try { write('stderr', message + '\n'); } catch { /* bounded output is final */ } }
    } else if (runtime.hasPendingJob()) {
      exitCode = 1;
      try { write('stderr', 'Asynchronous jobs are not supported in this synchronous rehearsal.\n'); } catch { /* output cap */ }
    }
    if (timedOut) exitCode = 124;
    if (truncated) exitCode = 125;
    return { ...streams, exitCode, truncated, memoryLimitBytes: memoryBytes, timedOut };
  } finally {
    result?.error?.dispose(); result?.value?.dispose();
    errorDescription?.dispose();
    context.dispose(); runtime.dispose();
  }
}
