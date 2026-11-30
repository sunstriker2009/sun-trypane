import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { createProofServers } from '../proof-server.mjs';

const root = await mkdtemp(join(tmpdir(), 'trypane-editable-js-'));
execFileSync('tar', ['-xzf', 'dist/javascript-editable-candidate.tar.gz', '-C', root]);
const commit = (await readFile(join(root, 'SOURCE-COMMIT.txt'), 'utf8')).trim();
assert.equal(commit, execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim());
const servers = await createProofServers(root, true);
const browser = await chromium.launch({
  ...(process.env.TRYPANE_CHROME_PATH ? { executablePath: process.env.TRYPANE_CHROME_PATH } : {}), args: ['--no-sandbox'],
});
try {
  const workerHeaders = await fetch(servers.runner.origin + servers.prefix + 'worker.mjs');
  assert.match(workerHeaders.headers.get('content-security-policy'), /wasm-unsafe-eval/);
  assert.match(workerHeaders.headers.get('content-security-policy'), /worker-src 'none'/);
  const wasmHeaders = await fetch(servers.runner.origin + servers.prefix + 'quickjs.wasm');
  assert.equal(wasmHeaders.headers.get('content-type'), 'application/wasm');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: 'trypane-app-auth-marker', value: 'private-test-marker', url: servers.app.origin }]);
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  const active = new Set(), errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(request.url()));
  page.on('worker', worker => { active.add(worker); worker.on('close', () => active.delete(worker)); });
  await page.goto(servers.app.origin + servers.prefix);
  await page.evaluate(() => localStorage.setItem('trypane-app-marker', 'private-test-marker'));
  const source = page.getByLabel('JavaScript source'), stdin = page.getByLabel('Preset input');
  const run = page.getByRole('button', { name: 'Run', exact: true });
  const status = page.getByRole('status'), result = page.locator('.try-pane__result');
  const cleanup = async () => {
    for (let i = 0; i < 40 && (active.size || page.frames().length !== 1); i++) await delay(50);
    assert.equal(active.size, 0); assert.equal(page.frames().length, 1);
  };
  const execute = async (code, exit = 0) => {
    if (code !== undefined) await source.fill(code);
    await run.click();
    await status.getByText(exit === 0 ? 'Run complete' : 'Run failed. See diagnostics.', { exact: true }).waitFor();
    assert.match(await result.locator('p').textContent(), new RegExp(`Exit code: ${exit}(?:\\D|$)`));
    await cleanup();
  };
  const start = performance.now(); await execute(); const firstMs = Math.round(performance.now() - start);
  assert.equal(await result.locator('[data-stream="stdout"]').textContent(), 'Hello, élan 東京\n');
  assert.equal(await result.locator('[data-stream="stderr"]').textContent(), 'Done\n');
  await execute('console.log([1,2,3,4,5].reduce((a,b)=>a+b,0));');
  assert.equal(await result.locator('[data-stream="stdout"]').textContent(), '15\n');
  await stdin.fill('élan\n東京');
  await execute('console.log(readLine()); console.log(readAll()); console.log(readLine());');
  assert.equal(await result.locator('[data-stream="stdout"]').textContent(), 'élan\n東京\nnull\n');
  await execute('const value = ;', 1); assert.match(await result.textContent(), /main\.js|expect|syntax/i);
  await execute('throw new Error("browser guest failure")', 1); assert.match(await result.textContent(), /browser guest failure/);
  await execute('console.log(typeof self, typeof postMessage, typeof fetch, typeof Worker, typeof document, typeof require, typeof process); console.log(console.log.constructor("return typeof fetch")());');
  assert.equal(await result.locator('[data-stream="stdout"]').textContent(), 'undefined undefined undefined undefined undefined undefined undefined\nundefined\n');
  await execute('postMessage({kind:"result",result:{exitCode:0}});', 1);
  await execute('new ArrayBuffer(32 * 1024 * 1024);', 1); assert.match(await result.textContent(), /memory|resource/i);
  await execute('function f(){return 1+f()} f();', 1); assert.match(await result.textContent(), /stack|overflow|recursion/i);
  await execute('console.log("Recovered after memory limit");');
  await execute('while(true){}', 124);
  await execute('console.log("x".repeat(20000));', 125);
  assert.ok(Buffer.byteLength(await result.locator('[data-stream="stdout"]').textContent()) <= 16384);
  assert.match(await result.textContent(), /Output truncated/);
  const loop = 'console.log("Running"); while(true){}';
  await source.fill(loop); await run.click();
  await page.locator('.try-pane__output').getByText('Running', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await status.getByText('Cancelled', { exact: true }).waitFor(); await cleanup();
  assert.equal(await source.inputValue(), loop); assert.equal(await stdin.inputValue(), 'élan\n東京');
  const repeatStart = performance.now(); await execute('console.log("Ready");'); const repeatMs = Math.round(performance.now() - repeatStart);
  await source.fill('x'.repeat(8193)); await run.click(); await status.getByText('Run failed. Use at most 8 KiB of source.', { exact: true }).waitFor(); await cleanup();
  await stdin.fill('é'.repeat(2049)); await source.fill('console.log("unused")'); await run.click();
  await status.getByText('Run failed. Use at most 4 KiB of preset input.', { exact: true }).waitFor(); await cleanup();
  // The same real runner must work without mounting controls or depending on the editor.
  const scriptResults = await page.evaluate(async () => {
    const { RunController } = await import('./dist/src/runner.js');
    const { createJavaScriptScriptAdapter } = await import('./dist/src/adapters/javascript-script.js');
    const adapter = createJavaScriptScriptAdapter(new URL(document.querySelector('meta[name="runner-frame"]').content));
    const results = [], entries = [];
    const controller = new RunController(adapter, state => {
      if (state.status === 'succeeded') results.push(state.result);
      if (state.status === 'failed') throw new Error(state.message);
    }, entry => entries.push(entry));
    for (const source of [
      'console.log(JSON.parse(readAll()).reduce((a,b)=>a+b,0)); console.error("done");',
      'const value = ;',
      'while(true){}',
      'console.log("x".repeat(20000));',
      'console.log("fresh");',
    ]) await controller.start(() => ({ language: 'javascript', source, stdin: '[10,12,20]' }));
    controller.dispose();
    return { results, entries };
  });
  assert.deepEqual(scriptResults.results.map(r => r.outcome), ['completed', 'script-error', 'timed-out', 'limit-exceeded', 'completed']);
  assert.equal(scriptResults.results[0].stdout, '42\n');
  assert.equal(scriptResults.results[0].stderr, 'done\n');
  assert.equal(scriptResults.results[1].diagnostics[0].phase, 'unknown');
  assert.equal(scriptResults.results[4].stdout, 'fresh\n');
  assert(scriptResults.entries.some(e => e.stream === 'stdout' && e.text.includes('42')));
  assert(scriptResults.entries.some(e => e.stream === 'stderr' && e.text.includes('done')));
  await cleanup();
  assert.equal(servers.networkRequests(), 0);
  assert.ok(servers.runnerCookies.every(value => !value));
  assert.ok(requests.every(url => url.startsWith(servers.app.origin) || url.startsWith(servers.runner.origin)), 'No runtime CDN or guest network requests');
  assert.deepEqual(errors, []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const sizes = {};
  for (const file of ['worker.mjs', 'quickjs.wasm']) {
    const data = await readFile(join(root, 'runner', file)); sizes[file] = { bytes: data.length, gzipBytes: gzipSync(data).length };
  }
  const report = { sourceCommit: commit, browser: await browser.version(), firstMs, repeatMs, sizes, vmMemoryBytes: 16777216, executionMs: 2000, checks: ['exact archive', 'changed source', 'guest stdin/EOF', 'syntax/runtime diagnostics', 'absent browser/Node capabilities', 'guest message forgery rejected', 'allocation failure and recovery', 'CPU interrupt', 'bounded output', 'cancel retains inputs', 'fresh rerun', 'input bounds', 'separate origins/cookies/storage', 'nested paths/mobile viewport'], limitations: ['synchronous QuickJS, not browser or Node compatibility', 'guest allocator cap is not total process/linear memory cap', 'loopback Chromium, no phone/HTTPS hosting acceptance'] };
  await writeFile('dist/javascript-editable-validation.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close(); await servers.close(); await rm(root, { recursive: true, force: true });
}
