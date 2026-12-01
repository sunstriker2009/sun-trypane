import { createLocalScriptAdapter } from './local-script.mjs';

export const goLocalCapabilities = {
  kind: 'script', language: 'go', runtime: 'Go 1.26 Docker CLI', environment: 'local', singleFile: true, presetStdin: true,
  api: ['one package main file', 'standard library with CGO disabled', 'preset UTF-8 stdin and EOF', 'stdout/stderr', 'ephemeral container files'],
  limits: [
    { resource: 'source', value: 32768, unit: 'utf8-bytes', scope: 'source' },
    { resource: 'stdin', value: 32768, unit: 'utf8-bytes', scope: 'preset input' },
    { resource: 'output', value: 65536, unit: 'utf8-bytes', scope: 'combined guest output; bounded runner diagnostics may follow' },
    { resource: 'execution', value: 45000, unit: 'milliseconds', scope: 'container attach, including cold standard-library compilation and execution; Docker operations have separate deadlines' },
    { resource: 'request', value: 90000, unit: 'milliseconds', scope: 'outer CLI watchdog; expiration is a runner error' },
    { resource: 'memory', value: 805306368, unit: 'bytes', scope: 'Docker container compiler and guest; not host Node/browser memory; OOM may report script-error' },
  ],
  limitations: ['Requires trusted provisioned CLI, Node.js 24 and Docker image.', 'Trusted local snippets only; not a public execution service.',
    'No third-party modules, CGO, interactive input, host mounts or external network.',
    'Compiler and guest exit codes overlap; diagnostic phase remains unknown.',
    'No general browser Go compilation/execution adapter is supplied.'],
};

export function createGoLocalAdapter({ runnerPath }) {
  return createLocalScriptAdapter({ runnerPath, language: 'go', filename: 'main.go', label: 'Go', capabilities: goLocalCapabilities, overallTimeoutMs: 90000 });
}
