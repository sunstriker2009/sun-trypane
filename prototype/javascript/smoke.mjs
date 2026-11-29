import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const runner = fileURLToPath(new URL('./run.mjs', import.meta.url));
async function runSnippet(source, { stdin, cancel = false } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'trypane-js-smoke-'));
  try {
    const sourcePath = join(directory, 'input.js');
    await writeFile(sourcePath, source);
    const args = [runner, sourcePath];
    if (stdin !== undefined) {
      const inputPath = join(directory, 'stdin.txt');
      await writeFile(inputPath, stdin); args.push(inputPath);
    }
    const child = spawn(process.execPath, args);
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => {
      stdout += chunk;
      if (cancel && stdout.includes('Running')) child.kill('SIGINT');
    });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const status = await new Promise((resolve, reject) => {
      child.once('error', reject); child.once('close', resolve);
    });
    return { status, stdout, stderr };
  } finally { await rm(directory, { recursive: true, force: true }); }
}

test('runs CommonJS with UTF-8 stdin/EOF, stdout/stderr and program exit status', async () => {
  const run = await runSnippet(`const fs = require('node:fs');
console.log('Hello, ' + fs.readFileSync(0, 'utf8') + '!');
console.error('Done');
process.exitCode = 7;`, { stdin: '東京' });
  assert.equal(run.status, 7, run.stderr);
  assert.equal(run.stdout, 'Hello, 東京!\n');
  assert.equal(run.stderr, 'Done\n');
});
test('reports syntax and runtime errors with submitted file locations', async () => {
  const syntax = await runSnippet('console.log("must not run");\nconst value = ;');
  assert.equal(syntax.status, 65, syntax.stderr);
  assert.match(syntax.stderr, /\/work\/main\.cjs:2/);
  assert.match(syntax.stderr, /SyntaxError/); assert.equal(syntax.stdout, '');
  const runtime = await runSnippet('const café = "é😀";\nmissing();');
  assert.equal(runtime.status, 1, runtime.stderr);
  assert.match(runtime.stderr, /ReferenceError: missing is not defined/);
  assert.match(runtime.stderr, /\/work\/main\.cjs:2:1/);
});
test('cancellation and execution deadline clean up and permit fresh runs', async () => {
  const cancel = await runSnippet('console.log("Running"); while (true) {}', { cancel: true });
  assert.equal(cancel.status, 130, cancel.stderr); assert.match(cancel.stderr, /Cancelled/);
  const timed = await runSnippet('while (true) {}');
  assert.equal(timed.status, 124, timed.stderr); assert.match(timed.stderr, /timed out/);
  const retry = await runSnippet('console.log("Ready")');
  assert.equal(retry.status, 0, retry.stderr); assert.equal(retry.stdout, 'Ready\n');
  const containers = spawnSync('docker', ['ps', '-aq', '--filter', 'name=trypane-javascript-'], { encoding: 'utf8' });
  assert.equal(containers.status, 0, containers.stderr); assert.equal(containers.stdout.trim(), '');
});
test('caps combined output and rejects source/stdin over 32 KiB', async () => {
  const output = await runSnippet('process.stdout.write("x".repeat(100000));');
  assert.equal(output.status, 125, output.stderr);
  assert.equal(Buffer.byteLength(output.stdout), 64 * 1024);
  assert.match(output.stderr, /Output limit reached/);
  assert.equal((await runSnippet('x'.repeat(32769))).status, 125);
  assert.equal((await runSnippet('', { stdin: 'é'.repeat(16385) })).status, 125);
});
test('uses a nonroot container with a read-only root and disabled external network', async () => {
  const run = await runSnippet(`const fs = require('node:fs');
if (!process.versions.node.startsWith('24.')) process.exit(5);
if (process.getuid() !== 65532) process.exit(2);
try { fs.writeFileSync('/opt/trypane/forbidden', 'x'); process.exit(3); }
catch (e) { if (!['EACCES', 'EROFS'].includes(e.code)) throw e; }
const socket = require('node:net').createConnection({ host: '1.1.1.1', port: 80 });
socket.on('connect', () => process.exit(4));
socket.on('error', () => console.log('Restricted'));`);
  assert.equal(run.status, 0, run.stderr); assert.equal(run.stdout, 'Restricted\n');
});
