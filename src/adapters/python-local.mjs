import { createLocalScriptAdapter } from './local-script.mjs';

export const pythonLocalCapabilities = {
  kind: 'script', language: 'python', runtime: 'CPython 3.14.2 Docker CLI', environment: 'local', singleFile: true, presetStdin: true,
  api: ['one Python file', 'CPython standard library', 'preset UTF-8 stdin and EOF', 'stdout/stderr', 'ephemeral /work and /tmp'],
  limits: [
    { resource: 'source', value: 32768, unit: 'utf8-bytes', scope: 'source' },
    { resource: 'stdin', value: 32768, unit: 'utf8-bytes', scope: 'preset input' },
    { resource: 'output', value: 65536, unit: 'utf8-bytes', scope: 'combined guest output; bounded runner diagnostics may follow' },
    { resource: 'execution', value: 10000, unit: 'milliseconds', scope: 'container attach syntax check/execution; Docker operations have separate deadlines' },
    { resource: 'memory', value: 805306368, unit: 'bytes', scope: 'Docker container, not host Node process; OOM may appear as script-error' },
  ],
  limitations: ['Requires provisioned CLI, Node.js 24 and Docker image.', 'Trusted local snippets only; not a public execution service.',
    'No third-party packages, interactive stdin, host mounts or external network.',
    'Syntax errors and guest exit codes overlap; diagnostic phase remains unknown.'],
};

export function createPythonLocalAdapter({ runnerPath }) {
  return createLocalScriptAdapter({ runnerPath, language: 'python', filename: 'main.py', label: 'Python', capabilities: pythonLocalCapabilities });
}
