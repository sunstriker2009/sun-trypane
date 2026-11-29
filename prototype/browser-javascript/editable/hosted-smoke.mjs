// Validate the deployed runtime using the staged editor at its intended app origin.
// Route fulfillment supplies only the editor; runtime responses come from live HTTPS.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
const app = 'https://sunstriker2009.github.io';
const base = app + '/sun-trypane/previews/javascript/';
const runner = 'https://trypane-javascript-runner.right-candy-6176.chatgpt.site';
const browser = await chromium.launch({ ...(process.env.TRYPANE_CHROME_PATH ? { executablePath: process.env.TRYPANE_CHROME_PATH } : {}), args: ['--no-sandbox'] });
try {
  const context = await browser.newContext({ viewport: { width: 430, height: 775 } });
  await context.addCookies([{ name: 'trypane-app-auth-marker', value: 'private-marker', url: app }]);
  if (process.env.TRYPANE_JS_HOST_ROOT) await context.route(base + '**', async route => {
    const path = new URL(route.request().url()).pathname.slice(new URL(base).pathname.length) || 'index.html';
    if (!/^(index\.html|demo\.css|dist\/[a-zA-Z0-9/.-]+\.js)$/.test(path) || path.includes('..')) return route.abort();
    const body = await readFile(resolve(process.env.TRYPANE_JS_HOST_ROOT, path));
    await route.fulfill({ body, contentType: path.endsWith('.html') ? 'text/html' : path.endsWith('.css') ? 'text/css' : 'text/javascript' });
  });
  const inventory=await (await context.request.get(runner+'/version.json')).json();
  assert.equal(inventory.sourceCommit,'b1ccb43ba065836c30fa941e451dd90a49012823');
  for (const path of ['/frame.html', '/frame.mjs', '/worker.mjs', '/quickjs.wasm']) {
    const r = await context.request.get(runner + path);
    assert.equal(r.status(), 200, path);
    const digest=createHash('sha256').update(await r.body()).digest('hex');
    if(digest!==inventory.assets[path.slice(1)] && path==='/frame.html') console.error('Unexpected public frame response:', await r.text());
    assert.equal(digest,inventory.assets[path.slice(1)],path+' deployed hash');
    assert.equal(r.headers()['x-content-type-options'], 'nosniff');
    assert.match(r.headers()['cache-control'], /no-transform/);
    assert.match(r.headers()['content-security-policy'], /frame-ancestors https:\/\/sunstriker2009.github.io/);
    if (path === '/worker.mjs') assert.match(r.headers()['content-security-policy'], /script-src 'self' 'wasm-unsafe-eval'.*connect-src 'self'.*worker-src 'none'/);
    if (path === '/quickjs.wasm') { assert.equal(r.headers()['content-type'], 'application/wasm'); assert(WebAssembly.validate(await r.body())); }
  }
  const writes = await context.request.post(runner + '/frame.html', { data: 'probe' }); assert.equal(writes.status(), 405);
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  const errors = [], requests = [], active = new Set();
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {requests.push(r.url()); if(r.url().startsWith(runner)) assert(!r.headers().cookie?.includes('trypane-app-auth-marker'));});
  page.on('worker', w => {active.add(w);w.on('close',()=>active.delete(w));});
  await page.goto(base);
  await page.evaluate(() => localStorage.setItem('trypane-app-marker', 'private-marker'));
  const source=page.getByLabel('JavaScript source'), stdin=page.getByLabel('Preset input');
  const run=page.getByRole('button',{name:'Run',exact:true}), status=page.getByRole('status'), result=page.locator('.try-pane__result');
  const cleanup=async()=>{await assert.doesNotReject(async()=>{for(let i=0;i<100&&active.size;i++) await new Promise(r=>setTimeout(r,50));assert.equal(active.size,0);assert.equal(page.frames().length,1);});};
  const execute=async(code,exit=0)=>{await source.fill(code);await run.click();await status.getByText(exit===0?'Run complete':'Run failed. See diagnostics.',{exact:true}).waitFor();assert.match(await result.textContent(),new RegExp('Exit code: '+exit+'(?:\\D|$)'));await cleanup();};
  await stdin.fill('élan\n東京');
  const start=Date.now();await execute('console.log(readLine()); console.error(readAll());');
  const firstMs=Date.now()-start;
  assert.equal(await result.locator('[data-stream="stdout"]').textContent(),'élan\n');
  assert.equal(await result.locator('[data-stream="stderr"]').textContent(),'東京\n');
  await execute('const value = ;',1);
  await execute('console.log(typeof fetch, typeof document, typeof process);');
  assert.match(await result.textContent(),/undefined undefined undefined/);
  await execute('new ArrayBuffer(32*1024*1024)',1);
  await execute('while(true){}',124);
  await execute('console.log("x".repeat(20000))',125);
  await source.fill('console.log("Running"); while(true){}');await run.click();
  await page.locator('.try-pane__output').getByText('Running',{exact:false}).waitFor();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();await status.getByText('Cancelled',{exact:true}).waitFor();await cleanup();
  await execute('console.log("Recovered");');
  assert.equal(await result.locator('[data-stream="stdout"]').textContent(),'Recovered\n');
  const example = page.getByLabel('Example', { exact: true });
  for (const [value, stdout, exit] of [
    ['greeting', 'Hello, élan 東京\n', 0],
    ['total', 'Total: 42\n', 0],
    ['json', 'Amina, Noah, 東京\nPeople: 3\n', 0],
    ['error', '', 1],
  ]) {
    await example.selectOption(value);
    assert.equal(active.size, 0, 'Selecting an example does not execute it');
    assert.equal(page.frames().length, 1);
    await execute(await source.inputValue(), exit);
    assert.equal(await result.locator('[data-stream="stdout"]').textContent(), stdout);
    if (value === 'greeting') assert.equal(await result.locator('[data-stream="stderr"]').textContent(), 'Done\n');
    if (value === 'error') assert.match(await result.textContent(), /Age must be a non-negative integer/);
  }
  await stdin.fill('32');
  await execute(await source.inputValue());
  assert.equal(await result.locator('[data-stream="stdout"]').textContent(), 'Age: 32\n');
  assert.deepEqual(errors,[]);
  assert(requests.every(url=>url.startsWith(base)||url.startsWith(runner+'/')), 'No other runtime requests');
  const version=await (await context.request.get(runner+'/version.json')).json();
  const report={runtimeSource:version.sourceCommit,editor:process.env.TRYPANE_JS_HOST_ROOT?'staged at intended origin':'live Pages',runner,firstMs,viewport:{width:430,height:775},checks:'selectable greeting/total/JSON/error examples and edited-input recovery, headers, anonymous runtime, UTF-8 streams, syntax, absent host APIs, memory/CPU/output limits, cancellation, recovery, cleanup'};
  await writeFile('dist/javascript-hosted-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
} finally { await browser.close(); }
