import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { RunController } from 'sun-trypane';
import { createPythonLocalAdapter } from 'sun-trypane/adapters/python-local';
const states = []; let entered;
const controller = new RunController(createPythonLocalAdapter({ runnerPath: process.argv[2] }), state => states.push(state), output => { if (output.text.includes('Running')) entered?.(); });
const execute = async (source, stdin = '') => {
  await controller.start(() => ({ language: 'python', source, stdin }));
  const state = states.at(-1); assert.equal(state.status, 'succeeded');
  // Every result is delivered only after container cleanup.
  assert.equal(execFileSync('docker', ['ps', '-aq', '--filter', 'name=trypane-python-'], { encoding: 'utf8' }).trim(), '');
  return state.result;
};
const cases = [
  ['sum', 'print(sum(range(6)))', '', 'completed', '15\n'],
  ['JSON filter', 'import json,sys\nprint([x["name"] for x in json.load(sys.stdin) if x["active"]])', '[{"name":"Amina","active":true}]', 'completed', "['Amina']\n"],
  ['Unicode and EOF', 'import sys\nprint(input())\nprint(sys.stdin.read())\nprint(repr(sys.stdin.read()))', 'élan\n東京', 'completed', "élan\n東京\n''\n"],
  ['standard libraries', 'import math,statistics,collections,datetime\nprint(math.isqrt(81), statistics.median([1,3,9]),collections.Counter("aba")["a"],datetime.date(2026,1,1).year)', '', 'completed', '9 3 2 2026\n'],
  ['streams', 'import sys\nprint("ok")\nprint("note",file=sys.stderr)', '', 'completed', 'ok\n', 'note\n'],
  ['syntax', 'print("must not run")\nx = ;', '', 'script-error', '', undefined, /SyntaxError/],
  ['runtime', 'missing()', '', 'script-error', '', undefined, /NameError/],
  ['guest exit 124', 'import sys\nsys.exit(124)', '', 'script-error'],
  ['guest exit 125', 'import sys\nsys.exit(125)', '', 'script-error'],
  ['source bound', '#' + 'é'.repeat(16384), '', 'invalid-request'],
  ['stdin bound', '', 'é'.repeat(16385), 'invalid-request'],
  ['output bound', 'print("x"*100000)', '', 'limit-exceeded'],
  ['real deadline', 'while True: pass', '', 'timed-out'],
  ['fresh state', 'print("private_value" in globals())', '', 'completed', 'False\n'],
];
for (const [name, source, stdin, outcome, stdout, stderr, diagnostic] of cases) {
  const result = await execute(source, stdin); assert.equal(result.outcome, outcome, name);
  if (stdout !== undefined) assert.equal(result.stdout, stdout, name);
  if (stderr !== undefined) assert.equal(result.stderr, stderr, name);
  if (diagnostic) { assert.match(result.stderr, diagnostic); assert.equal(result.diagnostics[0].phase, 'unknown'); }
  if (name.startsWith('guest exit')) assert.equal(result.exitCode, Number(name.split(' ').at(-1)));
}
const started = new Promise(resolve => { entered = resolve; });
const active = controller.start(() => ({ language: 'python', source: 'print("Running",flush=True)\nwhile True: pass' }));
await Promise.race([started, new Promise((_, reject) => { const timer = setTimeout(() => reject(Error('Run did not enter')), 45000); timer.unref(); })]);
controller.cancel(); await active; assert.equal(states.at(-1).status, 'cancelled');
assert.equal((await execute('print("Recovered")')).stdout, 'Recovered\n');
controller.dispose(); console.log('Installed Python API: 14 script cases, active cancellation, cleanup and recovery passed.');
