import { runSnippetCli } from '../container-runner.mjs';

await runSnippetCli({
  language: 'javascript',
  sourceLabel: 'JavaScript source',
  usage: 'Usage: node prototype/javascript/run.mjs PATH_TO_JS_FILE [STDIN_FILE]',
  image: 'trypane-javascript-prototype:local-v1',
  timeoutMs: 10_000,
  mounts: [
    '/work:rw,nosuid,nodev,noexec,size=32m,mode=1777',
    '/tmp:rw,nosuid,nodev,noexec,size=32m,mode=1777',
  ],
});
