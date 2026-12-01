import { checkLocalEditor } from '../local-editor-smoke.mjs';
await checkLocalEditor({
  serve: './python/serve.mjs', sourceLabel: 'Python source',
  invalidSource: 'café = "é😀"; missing()', invalidToken: 'café',
  diagnostic: /NameError: name 'missing' is not defined/, diagnosticButton: /Line 1 · Python error/,
  loop: 'import sys, time\nprint(sys.stdin.read(), flush=True)\ntime.sleep(30)',
  readInput: 'import sys\nprint(sys.stdin.read().replace("\\n", " / "))\nprint("EOF")',
});
