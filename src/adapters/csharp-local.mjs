import { createLocalScriptAdapter } from './local-script.mjs';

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

export function createCSharpLocalAdapter({ runnerPath }) {
  return createLocalScriptAdapter({ runnerPath, language: 'csharp', filename: 'Snippet.cs', label: 'C#', capabilities: cSharpLocalCapabilities });
}
