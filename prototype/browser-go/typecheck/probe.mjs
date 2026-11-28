import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';

// Stage only the two compared variants, below a nested path as on Pages.
const prefix = '/nested/trypane/';
const assets = new Map();
for (const variant of ['browser-go', 'browser-go-typecheck']) {
  for (const name of [variant === 'browser-go' ? 'source-check.wasm' : 'typecheck.wasm', 'wasm_exec.js']) {
    assets.set(`${prefix}dist/${variant}/${name}`, await readFile(`dist/${variant}/${name}`));
  }
}
const workerPath = `${prefix}prototype/browser-go/typecheck/worker.mjs`;
const worker = await readFile('prototype/browser-go/typecheck/worker.mjs', 'utf8');
assets.set(workerPath, Buffer.from(worker));
assets.set(workerPath.replace('worker.mjs', 'baseline.mjs'), Buffer.from(worker
  .replaceAll('browser-go-typecheck', 'browser-go').replace('typecheck.wasm', 'source-check.wasm')));
assets.set(prefix, Buffer.from('<!doctype html><title>Go type-checking probe</title>'));
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const data = assets.get(path);
  if (!data) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {
    'Content-Type': path.endsWith('.wasm') ? 'application/wasm' : path.endsWith('.js') || path.endsWith('.mjs') ? 'text/javascript' : 'text/html',
    'Content-Length': data.length,
    'Cache-Control': 'public, max-age=3600',
  });
  res.end(data);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  ...(process.env.TRYPANE_CHROME_PATH ? { executablePath: process.env.TRYPANE_CHROME_PATH } : {}),
  args: ['--no-sandbox'],
});
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto(origin + prefix);
  const run = async (source, { baseline = false, offline = false } = {}) => {
    const start = performance.now();
    await page.evaluate(async url => {
      window.probeWorker = new Worker(url, { type: 'module' });
      let ready;
      const loaded = new Promise((resolve, reject) => {
        ready = resolve;
        window.probeWorker.onerror = event => reject(new Error(event.message));
      });
      window.probeResult = new Promise((resolve, reject) => {
        window.probeWorker.onmessage = ({ data }) => {
          if (data.ready) ready();
          else if (data.failure) { ready(); reject(new Error(data.failure)); }
          else resolve(data.result);
        };
      });
      await Promise.race([loaded, new Promise((_, reject) => setTimeout(() => reject(new Error('Load deadline')), 15000))]);
    }, origin + (baseline ? workerPath.replace('worker.mjs', 'baseline.mjs') : workerPath));
    const loadedMs = performance.now() - start;
    const requestCount = requests.length;
    if (offline) await context.setOffline(true);
    try {
      const result = await page.evaluate(async source => {
        window.probeWorker.postMessage({ source });
        try {
          return await Promise.race([window.probeResult, new Promise((_, reject) => setTimeout(() => reject(new Error('Check deadline')), 10000))]);
        } finally { window.probeWorker.terminate(); }
      }, source);
      assert.equal(requests.length, requestCount, 'Type checking must not request imports or other assets');
      return { result, loadMs: Math.round(loadedMs), totalMs: Math.round(performance.now() - start) };
    } finally { if (offline) await context.setOffline(false); }
  };
  const valid = 'package main; import("fmt";"strings";"math";"strconv"); func main(){fmt.Println(strings.ToUpper(strconv.Itoa(int(math.Sqrt(9)))))}';
  const baselineCold = await run(valid, { baseline: true });
  const baselineWarm = [];
  for (let i = 0; i < 5; i++) baselineWarm.push(await run(valid, { baseline: true }));
  assert.equal(typeof baselineCold.result.output, 'string');
  const cold = await run(valid);
  const warm = [];
  for (let i = 0; i < 5; i++) warm.push(await run(valid));
  assert.deepEqual(cold.result.diagnostics, []);
  for (const sample of warm) assert.deepEqual(sample.result.diagnostics, []);
  const offline = await run(valid, { offline: true });
  assert.deepEqual(offline.result.diagnostics, []);
  const invalid = await run('package main\n//line hidden.go:900\nvar _ int = "é"', { offline: true });
  assert.match(invalid.result.diagnostics[0].message, /cannot use/);
  assert.equal(invalid.result.diagnostics[0].line, 3);
  assert.equal(invalid.result.diagnostics[0].column, 13);
  const badAPI = await run('package main; import "strings"; var _ = strings.ToUpper(123)', { offline: true });
  assert.match(badAPI.result.diagnostics[0].message, /cannot use/);
  const unsupported = await run('package main; import "net/http"', { offline: true });
  assert.match(unsupported.result.diagnostics[0].message, /Unsupported import/);
  const syntax = await run('package');
  assert.ok(syntax.result.diagnostics.length);
  assert.match((await run('x'.repeat(8193))).result.failure, /8 KiB/);
  const capped = await run('package main\n' + 'var _ int = "wrong"\n'.repeat(30));
  assert.equal(capped.result.diagnostics.length, 20);
  assert.equal(capped.result.truncated, true);
  // Kill an active check, as an adapter does for cancel/deadline, then start fresh.
  await page.evaluate(() => new Promise((resolve, reject) => {
    const worker = new Worker('prototype/browser-go/typecheck/worker.mjs', { type: 'module' });
    const deadline = setTimeout(() => { worker.terminate(); reject(new Error('Cancellation setup deadline')); }, 15000);
    worker.onerror = event => { clearTimeout(deadline); worker.terminate(); reject(new Error(event.message)); };
    worker.onmessage = ({ data }) => {
      if (data.failure) { clearTimeout(deadline); worker.terminate(); reject(new Error(data.failure)); }
      if (data.ready) {
        worker.postMessage({ source: 'package main; var _ int = "wrong"' });
        worker.terminate();
        clearTimeout(deadline);
        resolve();
      }
    };
  }));
  assert.deepEqual((await run(valid)).result.diagnostics, []);
  assert.ok(requests.every(url => url.startsWith(origin + prefix)), 'Only staged same-origin assets are allowed');
  const sizes = {};
  for (const [path, data] of assets) if (path.endsWith('.wasm')) sizes[path.split('/').at(-1)] = { bytes: data.length, gzipBytes: gzipSync(data).length };
  const timings = value => ({ loadMs: value.loadMs, totalMs: value.totalMs });
  const report = {
    sdk: (await readFile('dist/browser-go-typecheck/sdk.txt', 'utf8')).trim(), browser: await browser.version(),
    environment: 'Desktop Chromium, 390x844 viewport; loopback HTTP, no throttling, uncompressed responses; fresh browser context for cold assets; fresh worker with HTTP cache for five warm samples. Offline enabled after runtime instantiation, before type checking.',
    baselineCold: timings(baselineCold), baselineWarm: baselineWarm.map(timings),
    typecheckCold: timings(cold), typecheckWarm: warm.map(timings), offlineCheck: timings(offline), sizes,
    checks: ['offline imports', 'type mismatch', 'imported API mismatch', 'unsupported import', 'physical positions', 'syntax error', 'source cap', 'diagnostic cap', 'terminate and rerun', 'nested assets'],
  };
  await writeFile('dist/browser-go-typecheck/measurements.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
