import type { RunnerAdapter } from '../runner.js';
import type { ScriptAdapter, ScriptResult, RunnerCapabilities, ScriptDiagnostic } from '../script.js';
class CSharpDeadlineError extends Error {}
interface Snippet {
  source: string;
  input: string;
}

interface EditableResult {
  compilation: {
    success: boolean;
    diagnostics: { id: string; message: string; line: number | null; column?: number | null; severity?: string }[];
    truncated: boolean;
  };
  execution: { exitCode: number; stdout: string; stderr: string; truncated: boolean } | null;
  error: string | null;
}

function isEditableResult(value: unknown): value is EditableResult {
  if (!value || typeof value !== 'object') return false;
  const { compilation, execution, error } = value as Partial<EditableResult>;
  if (!compilation || typeof compilation.success !== 'boolean' || typeof compilation.truncated !== 'boolean' ||
      !Array.isArray(compilation.diagnostics) || compilation.diagnostics.length > 50 ||
      !compilation.diagnostics.every(item => item && typeof item.id === 'string' && item.id.length <= 32 && ['error', 'warning'].includes(item.severity ?? '') &&
        typeof item.message === 'string' && item.message.length <= 16384 && (item.line === null || Number.isInteger(item.line) && item.line! > 0) && (item.column === null || Number.isInteger(item.column) && item.column! > 0))) return false;
  if (!compilation.success) return execution === null && error === null;
  if (typeof error === 'string') return error.length <= 200 && execution === null;
  return error === null && !!execution && Number.isInteger(execution.exitCode) &&
    typeof execution.stdout === 'string' && execution.stdout.length <= 4096 &&
    typeof execution.stderr === 'string' && execution.stderr.length <= 4096 &&
    typeof execution.truncated === 'boolean';
}


export const cSharpBrowserCapabilities: RunnerCapabilities = {
  kind: 'script', language: 'csharp', runtime: '.NET 10 / Roslyn 5 browser candidate', environment: 'browser', singleFile: true, presetStdin: true,
  api: ['single console file', 'System.Runtime', 'System.Console', 'System.Linq', 'System.Collections'],
  limits: [
    { resource: 'source', value: 8192, unit: 'utf16-code-units', scope: 'source' },
    { resource: 'stdin', value: 4096, unit: 'utf16-code-units', scope: 'preset input' },
    { resource: 'output', value: 4096, unit: 'utf16-code-units', scope: 'each stdout/stderr stream' },
    { resource: 'execution', value: 2000, unit: 'milliseconds', scope: 'frame invocation deadline after entry; startup/compilation has a separate 45-second deadline' },
    { resource: 'request', value: 60000, unit: 'milliseconds', scope: 'host overall deadline' },
    { resource: 'memory', value: 268435456, unit: 'bytes', scope: 'Wasm linear memory, not total browser memory' },
  ], limitations: ['HTTPS trial verified; phone acceptance pending.', 'Trimmed browser runtime; compilation references do not guarantee every framework call can execute.', 'No arbitrary package restore.', 'Compiler diagnostics capped at 50.'],
};
function failure(outcome: ScriptResult['outcome'], message: string): ScriptResult {
  return { outcome, stdout: '', stderr: '', exitCode: null, truncated: false, diagnostics: [{ severity: 'error', phase: 'unknown', message }] };
}
export function createCSharpScriptAdapter(frameUrl: URL): ScriptAdapter {
  if (frameUrl.origin === location.origin || !['https:', 'http:'].includes(frameUrl.protocol) || frameUrl.username || frameUrl.password)
    throw new Error('Use a separate credential-free C# runner origin.');
  const bridge: RunnerAdapter<Snippet, EditableResult> = {
  async load() {},
  run(snippet, { signal, emit }) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      frame.title = 'Isolated C# runner';
      frame.hidden = true;
      frame.sandbox.add('allow-scripts', 'allow-same-origin');
      frame.src = frameUrl.href;

      const { port1, port2 } = new MessageChannel();
      const deadline = setTimeout(() => fail('The runner did not respond.', true), 60_000);
      let ended = false;
      function cleanup() {
        ended = true;
        clearTimeout(deadline);
        signal.removeEventListener('abort', abort);
        port1.close();
        frame.remove();
      }
      function fail(message: string, deadline = false) {
        if (ended) return;
        cleanup();
        reject(deadline ? new CSharpDeadlineError(message) : new Error(message));
      }
      function abort() {
        if (ended) return;
        port1.postMessage({ kind: 'cancel' });
        cleanup();
        reject(signal.reason);
      }
      signal.addEventListener('abort', abort, { once: true });
      frame.addEventListener('load', () => {
        if (!ended) frame.contentWindow?.postMessage({ type: 'trypane-editable-v1', ...snippet }, frameUrl.origin, [port2]);
      }, { once: true });
      port1.onmessage = ({ data }) => {
        if (ended) return;
        if (data?.kind === 'entered') {
          emit({ kind: 'progress', text: 'Execution started.' });
        } else if (data?.kind === 'error' && typeof data.message === 'string' && data.message.length <= 200) {
          fail(data.message);
        } else if (data?.kind === 'result' && isEditableResult(data.result)) {
          cleanup();
          resolve(data.result);
        } else {
          fail('Invalid response from the isolated runner.');
        }
      };
      document.body.append(frame);
    });
  },
};

  return {
    capabilities: cSharpBrowserCapabilities, load: context => bridge.load(context),
    async run(request, context) {
      context.signal.throwIfAborted();
      if (request?.language !== 'csharp') return failure('unsupported', 'This runner supports csharp only.');
      if (typeof request.source !== 'string' || request.source.length > 8192 ||
          (request.stdin !== undefined && (typeof request.stdin !== 'string' || request.stdin.length > 4096)))
        return failure('invalid-request', 'Use at most 8,192 source and 4,096 input UTF-16 code units.');
      try {
        const result = await bridge.run({ source: request.source, input: request.stdin ?? '' }, context);
        const diagnostics: ScriptDiagnostic[] = result.compilation.diagnostics.map(item => ({
          severity: (item as { severity?: string }).severity === 'warning' ? 'warning' : 'error', phase: 'compilation',
          message: item.id + ': ' + item.message,
          ...(item.line && item.column && item.line > 0 && item.column > 0 ? { location: { line: item.line, column: item.column } } : {}),
        }));
        if (!result.compilation.success) return { outcome: 'compilation-error', stdout: '', stderr: '', exitCode: null, truncated: result.compilation.truncated, diagnostics };
        if (result.error) return { ...failure('script-error', result.error), diagnostics: [...diagnostics, { severity: 'error', phase: 'execution', message: result.error }] };
        const execution = result.execution!;
        return { outcome: execution.truncated ? 'limit-exceeded' : execution.exitCode === 0 ? 'completed' : 'script-error',
          stdout: execution.stdout, stderr: execution.stderr, exitCode: execution.exitCode,
          truncated: result.compilation.truncated || execution.truncated, diagnostics };
      } catch (error) { context.signal.throwIfAborted(); return failure(error instanceof CSharpDeadlineError ? 'timed-out' : 'runner-error', error instanceof Error ? error.message : 'C# runner failed.'); }
    },
  };
}
