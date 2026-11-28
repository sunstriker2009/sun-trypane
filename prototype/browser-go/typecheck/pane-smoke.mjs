import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const directory = await mkdtemp(join(tmpdir(), 'trypane-go-pane-'));
execFileSync('tar', ['-xzf', 'dist/go-typecheck-preview.tar.gz', '-C', directory]);
assert.equal((await readFile(join(directory, 'SOURCE-COMMIT.txt'), 'utf8')).trim(), execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim());
let served = directory;
if (process.env.TRYPANE_SITE_ROOT) {
  served = resolve(process.env.TRYPANE_SITE_ROOT, 'previews/go-types');
  const entries = execFileSync('tar', ['-tzf', 'dist/go-typecheck-preview.tar.gz'], { encoding: 'utf8' }).trim().split('\n');
  for (const path of entries.filter(path => !path.endsWith('/'))) {
    assert.deepEqual(await readFile(join(served, path)), await readFile(join(directory, path)), `Pages candidate differs from the tested archive: ${path}`);
  }
}
const prefix = '/nested/trypane/previews/go-types/';
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (!path.startsWith(prefix)) throw new Error('Unknown path');
    const relative = path.slice(prefix.length) || 'index.html';
    const file = resolve(served, relative);
    if (!file.startsWith(served + sep)) throw new Error('Unknown path');
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') || file.endsWith('.mjs') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html',
      'Content-Length': data.length,
    });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  ...(process.env.TRYPANE_CHROME_PATH ? { executablePath: process.env.TRYPANE_CHROME_PATH } : {}),
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(25000);
  const requests = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push({ url: request.url(), method: request.method() }));
  await page.goto(origin + prefix);
  const source = page.getByRole('textbox', { name: 'Go source' });
  const check = page.getByRole('button', { name: 'Check types', exact: true });
  const cancel = page.getByRole('button', { name: 'Cancel', exact: true });
  const status = page.getByRole('status');
  const result = page.locator('.try-pane__result');
  assert.ok(!requests.some(r => r.url.endsWith('.wasm')), 'Runtime must load on first check only');
  await check.focus(); await page.keyboard.press('Enter');
  await status.getByText('Type errors found', { exact: true }).waitFor();
  assert.match(await result.textContent(), /Line 6, byte column 25.*cannot use/);
  assert.equal(await check.evaluate(button => document.activeElement === button), true);
  const valid = 'package main; import "strings"; var _ = strings.ToUpper("hello")';
  await source.fill(valid);
  await check.click(); await status.getByText('Type check passed', { exact: true }).waitFor();
  await source.fill('package main; import "net/http"');
  await check.click(); await status.getByText('Type errors found', { exact: true }).waitFor();
  assert.match(await result.textContent(), /Unsupported import/);
  await source.fill(valid);
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  await page.route('**/typecheck.wasm', async route => { await blocked; await route.abort().catch(() => {}); });
  const requested = page.waitForRequest('**/typecheck.wasm');
  await check.click(); await requested;
  await status.getByText('Loading runner…', { exact: true }).waitFor();
  await cancel.click(); await status.getByText('Cancelled', { exact: true }).waitFor();
  assert.equal(await source.inputValue(), valid);
  release(); await page.unroute('**/typecheck.wasm');
  await check.click(); await status.getByText('Type check passed', { exact: true }).waitFor();
  await page.route('**/typecheck.wasm', route => route.fulfill({ status: 503, body: 'Temporarily unavailable' }));
  await check.click(); await status.getByText(/Run failed.*could not load/).waitFor();
  assert.equal(await source.inputValue(), valid);
  await page.unroute('**/typecheck.wasm');
  await check.click(); await status.getByText('Type check passed', { exact: true }).waitFor();
  const count = requests.length;
  await source.evaluate(input => { input.value = 'é'.repeat(4097); });
  await check.click(); await status.getByText(/Run failed.*8 KiB/).waitFor();
  assert.equal(requests.length, count, 'Reject oversize input before loading the worker');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'No horizontal page overflow at 390 px');
  await source.fill(valid); await check.click(); await status.getByText('Type check passed', { exact: true }).waitFor();
  await page.getByText('Phone trial and measurements', { exact: true }).click();
  const reportBox = page.getByRole('textbox', { name: 'Local test report' });
  const localReport = JSON.parse(await reportBox.inputValue());
  assert.equal(localReport.sourceCommit, execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim());
  assert.ok(localReport.observations.length >= 5);
  const passed = localReport.observations.find(item => item.outcome === 'passed');
  assert.ok(passed.totalMs >= 0 && passed.loadMs >= 0 && passed.checkMs >= 0);
  assert.ok(passed.wasm.decodedBytes > 0, 'Record runtime download bytes when ResourceTiming exposes them');
  assert.ok(!JSON.stringify(localReport).includes(valid), 'Test report excludes source');
  assert.deepEqual(errors, []);
  assert.ok(requests.every(r => r.method === 'GET' && r.url.startsWith(origin + prefix)), 'Source must stay on-device');
  const report = { browser: await browser.version(), viewport: '390x844', packageSource: (await readFile(join(directory, 'SOURCE-COMMIT.txt'), 'utf8')).trim(), passed: ['exact tarball under nested path', 'lazy load', 'keyboard focus', 'type diagnostics', 'supported/unsupported imports', 'cancel loading preserves source', 'load failure and recovery', 'UTF-8 input limit before loading', 'mobile layout', 'same-origin GET only', 'local timing/byte report', 'report excludes source', ...(process.env.TRYPANE_SITE_ROOT ? ['staged archive parity'] : [])] };
  await writeFile('dist/browser-go-typecheck/pane-validation.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
