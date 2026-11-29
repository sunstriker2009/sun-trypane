import assert from 'node:assert/strict';
import { createProofServers } from './proof-server.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = resolve(process.env.TRYPANE_JS_PROOF_ROOT || 'dist/javascript-proof');
const servers = await createProofServers(root);
const { app, runner, frameUrl, prefix } = servers;
const appOrigin = app.origin;
const browser = await chromium.launch({
  ...(process.env.TRYPANE_CHROME_PATH ? { executablePath: process.env.TRYPANE_CHROME_PATH } : {}), args: ['--no-sandbox'],
});
try {
  const headers = await fetch(frameUrl);
  assert.match(headers.headers.get('content-security-policy'), new RegExp(`frame-ancestors ${appOrigin}`));
  assert.match(headers.headers.get('content-security-policy'), /connect-src 'none'/);
  const workerHeaders = await fetch(runner.origin + prefix + 'worker.mjs');
  assert.match(workerHeaders.headers.get('content-security-policy'), /worker-src 'none'/);
  assert.match(workerHeaders.headers.get('content-type'), /javascript/);
  assert.equal((await fetch(frameUrl, { method: 'POST' })).status, 405);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: 'trypane-app-auth-marker', value: 'private-test-marker', url: appOrigin }]);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => console.error('Page error:', error));
  if (process.env.TRYPANE_JS_DEBUG) page.on('console', message => console.log('Browser:', message.text()));
  const activeWorkers = new Set();
  let createdWorkers = 0;
  page.on('worker', worker => { createdWorkers++; activeWorkers.add(worker); worker.on('close', () => activeWorkers.delete(worker)); });
  const noWorkers = async () => {
    for (let i = 0; i < 40 && activeWorkers.size; i++) await delay(50);
    assert.equal(activeWorkers.size, 0, 'Disposable execution workers must close');
  };
  await page.goto(appOrigin + prefix);
  await page.evaluate(() => localStorage.setItem('trypane-app-marker', 'private-test-marker'));
  const choice = page.getByLabel('Fixed case');
  const stdin = page.getByLabel('Preset input');
  const run = page.getByRole('button', { name: 'Run', exact: true });
  const status = page.getByRole('status');
  const result = page.locator('.try-pane__result');
  const execute = async (scenario, outcome) => {
    if (process.env.TRYPANE_JS_DEBUG) console.log('Starting case:', scenario);
    await choice.selectOption(scenario); await run.click();
    try { await status.getByText(outcome, { exact: true }).waitFor(); }
    catch (error) { throw new Error(`${scenario}: ${await status.textContent()} (${error.message})`); }
    await noWorkers();
    assert.equal(page.frames().length, 1, 'Finished frames must be removed');
  };
  const start = performance.now();
  await execute('console', 'Probe complete');
  const firstMs = Math.round(performance.now() - start);
  assert.match(await result.textContent(), /Exit code: 7/);
  assert.equal(await result.locator('[data-stream="stdout"]').textContent(), 'Hello, élan 東京\n');
  assert.equal(await result.locator('[data-stream="stderr"]').textContent(), 'Fixed stderr\n');
  await execute('error', 'Probe returned an error');
  assert.match(await result.textContent(), /Fixed JavaScript error/);
  const beforeBoundary = servers.workerRequests();
  await execute('boundary', 'Probe complete');
  assert.equal(servers.workerRequests(), beforeBoundary + 1, 'A forbidden nested worker must not fetch its script');
  assert.match(await result.textContent(), /checks passed/);
  assert.equal(servers.networkRequests(), 0, 'CSP must prevent requests, not just CORS response access');
  assert.ok(servers.runnerCookies.every(value => !value), 'App cookies must not reach the runner origin');
  await execute('output', 'Probe returned an error');
  const output = await result.locator('[data-stream="stdout"]').textContent();
  assert.ok(Buffer.byteLength(output) <= 16384 && Buffer.byteLength(output) > 15000);
  assert.match(await result.textContent(), /Output truncated/);
  await execute('timeout', 'Run failed. JavaScript execution timed out.');
  await choice.selectOption('cancel'); await run.click();
  await page.locator('.try-pane__output').getByText('Running', { exact: false }).waitFor();
  // A forged window message cannot settle the private port or bypass the deadline.
  await page.evaluate(url => document.querySelector('iframe').contentWindow.postMessage({ kind: 'result', result: { exitCode: 0 } }, new URL(url).origin), frameUrl);
  await delay(100);
  assert.equal(await status.textContent(), 'Running…');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await status.getByText('Cancelled', { exact: true }).waitFor(); await noWorkers();
  assert.equal(await choice.inputValue(), 'cancel'); assert.equal(await stdin.inputValue(), 'élan 東京');
  await execute('console', 'Probe complete');
  await stdin.fill('é'.repeat(2049)); await run.click();
  await status.getByText('Run failed. Use at most 4 KiB of preset input.', { exact: true }).waitFor();
  assert.equal(page.frames().length, 1);
  await stdin.fill('Literal input; not code');

  // Check the boundary's own input gate, bypassing host-side validation.
  for (const request of [
    { type: 'trypane-js-fixed-v1', caseName: 'console', stdin: '', source: 'throw new Error("must not execute")' },
    { type: 'trypane-js-fixed-v1', caseName: 'unknown', stdin: '' },
    { type: 'trypane-js-fixed-v1', caseName: 'console', stdin: 'é'.repeat(2049) },
  ]) {
    const rejected = await page.evaluate(async ({ url, request }) => {
      const frame = document.createElement('iframe'); frame.src = url;
      const loaded = new Promise(resolve => frame.onload = resolve);
      document.body.append(frame); await loaded;
      const channel = new MessageChannel();
      const result = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Input gate did not respond')), 3000);
        channel.port1.onmessage = ({ data }) => { clearTimeout(timer); resolve(data); };
      });
      frame.contentWindow.postMessage(request, new URL(url).origin, [channel.port2]);
      try { return await result; } finally { frame.remove(); channel.port1.close(); }
    }, { url: frameUrl, request });
    assert.equal(rejected.kind, 'error'); assert.match(rejected.message, /Source is not accepted/); await noWorkers();
  }

  // Same-origin sibling messages have the right origin but are not the parent.
  await page.evaluate(async url => {
    for (const [name, src] of [['raw-runner', url], ['wrong-source', '/sibling']]) {
      const frame = document.createElement('iframe'); frame.name = name; frame.id = name; frame.src = src;
      const loaded = new Promise(resolve => frame.onload = resolve);
      document.body.append(frame); await loaded;
    }
  }, frameUrl);
  const wrongSource = await page.frame({ name: 'wrong-source' }).evaluate(async url => {
    const channel = new MessageChannel();
    let responded = false; channel.port1.onmessage = () => { responded = true; };
    parent.document.querySelector('#raw-runner').contentWindow.postMessage({ type: 'trypane-js-fixed-v1', caseName: 'console', stdin: '' }, new URL(url).origin, [channel.port2]);
    await new Promise(resolve => setTimeout(resolve, 150));
    channel.port1.close(); return responded;
  }, frameUrl);
  await page.evaluate(() => { document.querySelector('#raw-runner').remove(); document.querySelector('#wrong-source').remove(); });
  assert.equal(wrongSource, false); await noWorkers();
  // The served frame policy also rejects an actual unauthorized embedding origin.
  const foreign = await context.newPage();
  await foreign.goto(appOrigin.replace('127.0.0.1', 'localhost') + '/sibling');
  await foreign.evaluate(async url => {
    const frame = document.createElement('iframe'); frame.src = url;
    const loaded = new Promise(resolve => frame.onload = resolve);
    document.body.append(frame); await loaded;
  }, frameUrl);
  const denied = foreign.frames().find(frame => frame !== foreign.mainFrame());
  assert.ok(denied, 'Expected the unauthorized embedding attempt');
  assert.notEqual(await denied.evaluate(() => document.title), 'Fixed JavaScript runner', 'frame-ancestors must prevent the runner document from loading under an unauthorized parent');
  await foreign.close();
  const repeatStart = performance.now(); await execute('console', 'Probe complete');
  const repeatMs = Math.round(performance.now() - repeatStart);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await choice.selectOption('cancel'); await run.click();
  await page.locator('.try-pane__output').getByText('Running', { exact: false }).waitFor();
  await page.close(); await noWorkers();
  assert.ok(createdWorkers >= 8, 'Observe actual dedicated worker creation and closure');
  const report = { sourceCommit: (await readFile(resolve(root, 'SOURCE-COMMIT.txt'), 'utf8')).trim(), browser: await browser.version(), firstMs, repeatMs, origins: { app: appOrigin, runner: runner.origin }, checks: ['separate hostnames and origins', 'frame/worker CSP and unauthorized embedding', 'no app cookies', 'private port', 'parent/source gate', 'input/source gate', 'UTF-8 input', 'stdout/stderr/exit', 'runtime error', 'network and nested-worker blocks', 'output cap', 'deadline', 'cancel and rerun', 'worker/frame cleanup', 'page close', 'nested paths/mobile viewport'], limitations: ['fixed cases only', 'native browser JS, not Node APIs', 'no hard memory cap', 'no phone/HTTPS deployment acceptance'] };
  await writeFile(resolve(root, 'measurements.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  await servers.close();
}
