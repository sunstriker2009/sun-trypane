import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const runner = fileURLToPath(new URL('./run.mjs', import.meta.url));
async function execute(source, stdin = '', cancel = false) {
  const root = await mkdtemp(join(tmpdir(), 'trypane-python-smoke-'));
  try {
    await writeFile(join(root, 'main.py'), source); await writeFile(join(root, 'stdin'), stdin);
    const child = spawn(process.execPath, [runner, join(root, 'main.py'), join(root, 'stdin')]);
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', text => { stdout += text; if (cancel && stdout.includes('Running')) child.kill('SIGINT'); });
    child.stderr.setEncoding('utf8').on('data', text => { stderr += text; });
    const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
    return { code, stdout, stderr };
  } finally { await rm(root, { recursive: true, force: true }); }
}
test('Python UTF-8 input, EOF, streams and exit code', async () => {
  const result = await execute('import sys\nprint(input())\nprint(sys.stdin.read())\nprint(repr(sys.stdin.read()))\nprint("note", file=sys.stderr)\nsys.exit(7)', 'élan\n東京');
  assert.equal(result.code, 7, result.stderr); assert.equal(result.stdout, "élan\n東京\n''\n"); assert.equal(result.stderr, 'note\n');
});
test('syntax check precedes execution and tracebacks locate edited source', async () => {
  let result = await execute('print("must not run")\nx = ;');
  assert.equal(result.code, 65, result.stderr); assert.equal(result.stdout, ''); assert.match(result.stderr, /main.py", line 2/); assert.match(result.stderr, /SyntaxError/);
  result = await execute('café = "é😀"\nmissing()');
  assert.equal(result.code, 1, result.stderr); assert.match(result.stderr, /main.py", line 2/); assert.match(result.stderr, /NameError/);
});
test('output/source/stdin limits, cancellation, real deadline and fresh recovery', async () => {
  const output = await execute('print("x" * 100000)');
  assert.equal(output.code, 125, output.stderr); assert.equal(Buffer.byteLength(output.stdout), 65536);
  assert.equal((await execute('#' + 'é'.repeat(16384))).code, 125);
  assert.equal((await execute('', 'é'.repeat(16385))).code, 125);
  assert.equal((await execute('print("Running", flush=True)\nwhile True: pass', '', true)).code, 130);
  assert.equal((await execute('while True: pass')).code, 124);
  assert.equal((await execute('print("Recovered")')).stdout, 'Recovered\n');
  const remaining = spawnSync('docker', ['ps', '-aq', '--filter', 'name=trypane-python-'], { encoding: 'utf8' });
  assert.equal(remaining.status, 0, remaining.stderr); assert.equal(remaining.stdout.trim(), '');
});
test('pinned CPython, nonroot, read-only root, no external network or pip packages', async () => {
  const result = await execute(`import os, sys, socket, importlib.util
assert sys.version_info[:3] == (3,14,2)
assert os.getuid() == 65532
assert importlib.util.find_spec('numpy') is None
try:
    open('/opt/trypane/forbidden', 'w')
except OSError:
    pass
else:
    raise AssertionError('writable root')
s = socket.socket()
s.settimeout(1)
try:
    s.connect(('1.1.1.1', 80))
except OSError:
    print('Restricted')
else:
    raise AssertionError('external network')
finally:
    s.close()`);
  assert.equal(result.code, 0, result.stderr); assert.equal(result.stdout, 'Restricted\n');
});
test('container memory ceiling stops allocation and permits a fresh run', async () => {
  const result = await execute('x = bytearray(1024 * 1024 * 1024)');
  assert.notEqual(result.code, 0); // OOM kill and MemoryError are both valid; do not call either a deadline.
  assert.equal((await execute('print(6*7)')).stdout, '42\n');
});
