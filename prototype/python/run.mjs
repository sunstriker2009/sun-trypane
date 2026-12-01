import { runSnippetCli } from '../container-runner.mjs';

await runSnippetCli({
  language: 'python',
  sourceLabel: 'Python source',
  usage: 'Usage: node prototype/python/run.mjs PATH_TO_PY_FILE [STDIN_FILE]',
  image: 'trypane-python-prototype:local-v1',
  timeoutMs: 10_000,
  mounts: [
    '/work:rw,nosuid,nodev,noexec,size=32m,mode=1777',
    '/tmp:rw,nosuid,nodev,noexec,size=32m,mode=1777',
  ],
});
