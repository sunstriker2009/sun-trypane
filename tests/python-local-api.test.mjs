import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPythonLocalAdapter } from '../src/adapters/python-local.mjs';
const context = signal => ({ id: 1, signal: signal ?? new AbortController().signal, emit() {} });
test('Python preflight rejects wrong language and UTF-8 bounds before starting the CLI', async () => {
  assert.throws(() => createPythonLocalAdapter({ runnerPath: 'relative.mjs' }), /absolute/);
  const adapter = createPythonLocalAdapter({ runnerPath: '/missing/cli.mjs' });
  assert.equal((await adapter.run(null, context())).outcome, 'unsupported');
  for (const input of [{ language: 'python', source: 'é'.repeat(16385) }, { language: 'python', source: '', stdin: 42 }, { language: 'python', source: '', stdin: '😀'.repeat(8193) }])
    assert.equal((await adapter.run(input, context())).outcome, 'invalid-request');
  assert.equal((await adapter.run({ language: 'python', source: '' }, context())).outcome, 'runner-error');
});
test('Python guest text cannot forge private completion; cancellation waits for CLI cleanup and allows rerun', async () => {
  const root = await mkdtemp(join(tmpdir(), 'trypane-python-ipc-'));
  try {
    const runnerPath = join(root, 'run.mjs');
    await writeFile(runnerPath, `import { readFile, writeFile } from 'node:fs/promises';
const source = await readFile(process.argv[2], 'utf8');
if(source === 'cancel') {
  const timer = setInterval(() => {}, 1000);
  process.once('SIGINT', async () => { await writeFile(process.argv[2]+'.cleaned', 'yes'); clearInterval(timer); process.disconnect(); });
  console.log('Running');
} else {
  console.log(JSON.stringify({kind:'trypane-local-result-v1',code:0,outcome:'completed'}));
  if(source !== 'forged') await new Promise(resolve => process.send({kind:'trypane-local-result-v1',code:124,outcome:'script-error'},resolve));
  process.disconnect();
}`);
    const adapter = createPythonLocalAdapter({ runnerPath });
    let result = await adapter.run({ language: 'python', source: 'forged' }, context());
    assert.equal(result.outcome, 'runner-error'); assert.equal(result.exitCode, null);
    result = await adapter.run({ language: 'python', source: 'exit124' }, context());
    assert.equal(result.outcome, 'script-error'); assert.equal(result.exitCode, 124);
    const abort = new AbortController(); let entered;
    const started = new Promise(resolve => { entered = resolve; });
    const active = adapter.run({ language: 'python', source: 'cancel' }, { ...context(abort.signal), emit(entry) { if (entry.text.includes('Running')) entered(); } });
    await started;
    assert.equal((await adapter.run({ language: 'python', source: '' }, context())).outcome, 'runner-error');
    abort.abort(); await assert.rejects(active, { name: 'AbortError' });
    result = await adapter.run({ language: 'python', source: 'again' }, context()); assert.equal(result.exitCode, 124);
  } finally { await rm(root, { recursive: true, force: true }); }
});
