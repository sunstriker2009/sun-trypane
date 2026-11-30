import { fork } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, isAbsolute } from 'node:path';

export const cSharpLocalCapabilities = {
  kind: 'script', language: 'csharp', runtime: '.NET 10 Docker CLI', environment: 'local', singleFile: true, presetStdin: true,
  api: ['single console file', 'SDK reference assemblies', 'preset Console input', 'stdout/stderr'],
  limits: [
    { resource: 'source', value: 32768, unit: 'utf8-bytes', scope: 'source' },
    { resource: 'stdin', value: 32768, unit: 'utf8-bytes', scope: 'preset input' },
    { resource: 'output', value: 65536, unit: 'utf8-bytes', scope: 'combined guest output; bounded runner diagnostics may follow' },
    { resource: 'execution', value: 30000, unit: 'milliseconds', scope: 'container attach compilation/execution; Docker operations have separate deadlines' },
    { resource: 'memory', value: 805306368, unit: 'bytes', scope: 'Docker container, not host Node process' },
  ],
  limitations: ['Requires provisioned CLI and Docker image.', 'Trusted local snippets only.',
    'Compiler and guest exit codes overlap; compiler diagnostic phase remains unknown.'],
};
const failure = (outcome, message) => ({ outcome, stdout: '', stderr: '', exitCode: null, truncated: false,
  diagnostics: [{ severity: 'error', phase: 'unknown', message }] });

export function createCSharpLocalAdapter({ runnerPath }) {
  if (!isAbsolute(runnerPath)) throw new Error('Configure an absolute trusted CLI path.');
  let busy = false;
  return {
    capabilities: cSharpLocalCapabilities, async load() {},
    async run(request, context) {
      context.signal.throwIfAborted();
      if (request?.language !== 'csharp') return failure('unsupported', 'This runner supports csharp only.');
      if (typeof request.source !== 'string' || Buffer.byteLength(request.source) > 32768 ||
          (request.stdin !== undefined && (typeof request.stdin !== 'string' || Buffer.byteLength(request.stdin) > 32768)))
        return failure('invalid-request', 'Source and preset input each allow at most 32 KiB UTF-8.');
      if (busy) return failure('runner-error', 'The local runner is still stopping. Await the previous start promise before retrying.');
      busy = true;
      let directory;
      try {
        directory = await mkdtemp(join(tmpdir(), 'trypane-csharp-api-'));
        const source = join(directory, 'Snippet.cs'), stdin = join(directory, 'stdin.txt');
        await writeFile(source, request.source); await writeFile(stdin, request.stdin ?? '');
        context.signal.throwIfAborted();
        return await new Promise((resolve, reject) => {
          const child = fork(runnerPath, [source, stdin], { execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
          let stdout = '', stderr = '', bytes = 0, exceeded = false, startupError = false, completion;
          const abort = () => child.kill('SIGINT');
          context.signal.addEventListener('abort', abort, { once: true });
          const deadline = setTimeout(() => { startupError = true; child.kill('SIGINT'); }, 60000);
          const collect = (stream, text) => {
            if (exceeded) return;
            bytes += Buffer.byteLength(text);
            if (bytes > 66560) { exceeded = true; child.kill('SIGINT'); return; }
            if (stream === 'stdout') stdout += text; else stderr += text;
            if (!context.signal.aborted) context.emit({ kind: stream === 'stdout' ? 'progress' : 'diagnostic', stream, text });
          };
          child.stdout.setEncoding('utf8').on('data', text => collect('stdout', text));
          child.stderr.setEncoding('utf8').on('data', text => collect('stderr', text));
          child.on('message', value => {
            if (!completion && value?.kind === 'trypane-local-result-v1' && Number.isInteger(value.code) && value.code >= 0 && value.code <= 255 &&
                ['completed', 'script-error', 'timed-out', 'limit-exceeded', 'runner-error'].includes(value.outcome))
              completion = { code: value.code, outcome: value.outcome };
          });
          child.once('error', () => { startupError = true; });
          child.once('close', () => {
            clearTimeout(deadline); context.signal.removeEventListener('abort', abort);
            if (context.signal.aborted) { reject(context.signal.reason); return; }
            const outcome = exceeded ? 'limit-exceeded' : startupError || !completion ? 'runner-error' : completion.outcome;
            resolve({ outcome, stdout, stderr, exitCode: completion?.code ?? null, truncated: exceeded || outcome === 'limit-exceeded',
              diagnostics: outcome !== 'completed' ? [{ severity: 'error', phase: 'unknown', message: stderr || 'Local runner failed or did not report completion.' }] : [] });
          });
        });
      } catch (error) { context.signal.throwIfAborted(); return failure('runner-error', 'Could not start the configured local C# CLI.'); }
      finally { try { if (directory) await rm(directory, { recursive: true, force: true }); } finally { busy = false; } }
    },
  };
}
