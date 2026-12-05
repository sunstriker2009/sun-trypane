import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { createProofServers } from '../prototype/browser-javascript/proof-server.mjs';

const repo = resolve('.');
const root = await mkdtemp(join(tmpdir(), 'trypane-package-'));
const run = (cmd, args, cwd = repo) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 });
let browser, servers;
try {
  await mkdir('dist/package', { recursive: true });
  const packed = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', resolve('dist/package')]));
  const archive = resolve('dist/package', packed[0].filename);
  assert(packed[0].files.some(f => f.path === 'dist/src/index.d.ts'));
  assert(packed[0].files.some(f => f.path === 'src/pane.css'));
  assert(packed[0].files.some(f => f.path === 'tools/runtime-manifest-cli.mjs'));
  assert(packed[0].files.every(f => !/\.wasm$|node_modules|^prototype\/|^demo\/|^tests\//.test(f.path)));
  const host = join(root, 'host'); await mkdir(host);
  await writeFile(join(host, 'package.json'), '{"name":"independent-script-example","private":true,"type":"module"}\n');
  run('npm', ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', archive], host);
  const installed = join(host, 'node_modules/trypane');
  const pkg = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert.equal(pkg.private, true); assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.name, 'trypane'); assert.equal(pkg.author, 'sunsurfer');
  assert.equal(await readFile(join(installed, 'LICENSE'), 'utf8'), await readFile('LICENSE', 'utf8'));
  assert.equal(await readFile(join(installed, 'NOTICE.md'), 'utf8'), await readFile('NOTICE.md', 'utf8'));
  assert(!pkg.dependencies && !pkg.optionalDependencies && !pkg.peerDependencies, 'No consumer runtime dependencies');
  // Public exports must resolve without repository files or a DOM.
  run(process.execPath, ['--input-type=module', '-e', `for (const name of ['trypane','trypane/core','trypane/pane','trypane/adapters/javascript','trypane/adapters/regex','trypane/adapters/csharp','trypane/adapters/csharp-local','trypane/adapters/python-local','trypane/adapters/python','trypane/adapters/go-local']) await import(name);`], host);
  await copyFile('examples/package-consumer/consumer.ts', join(host, 'consumer.ts'));
  await copyFile('examples/package-consumer/index.html', join(host, 'index.html'));
  await writeFile(join(host, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noEmit: true, lib: ['ES2022', 'DOM'] }, files: ['consumer.ts'] }));
  run(process.execPath, [join(repo, 'node_modules/typescript/bin/tsc'), '-p', join(host, 'tsconfig.json')]);
  const editor = join(host, 'dist/prototype/browser-javascript/editable/editor.js');
  await build({ absWorkingDir: host, entryPoints: ['consumer.ts'], outfile: editor, bundle: true, format: 'esm', platform: 'browser', metafile: true }).then(async result => {
    assert(Object.keys(result.metafile.inputs).every(path => path === 'consumer.ts' || path.startsWith('node_modules/trypane/')), 'Consumer uses only installed public package');
    await writeFile(join(root, 'bundle-inputs.json'), JSON.stringify(result.metafile.inputs));
  });
  await copyFile(editor.replace(/\.js$/, '.css'), join(host, 'demo.css'));
  nodeRuntime();
  function nodeRuntime() { run(process.execPath, ['prototype/browser-javascript/editable/build.mjs']); run('bash', ['prototype/browser-javascript/editable/stage.sh', join(root, 'runtime-candidate')]); }
  // Provision only the standalone runtime from the independently built artifact.
  run('tar', ['-xzf', resolve('dist/javascript-editable-candidate.tar.gz'), '-C', root, './runner']);
  const { javaScriptCapabilities } = await import(`file://${installed}/dist/src/adapters/javascript-script.js`);
  const sourceCommit = run('git', ['rev-parse', 'HEAD']).trim();
  const metadata = { schemaVersion: 1, bundleId: 'javascript-script', bundleVersion: '0.1.0', sourceCommit, buildVariant: 'editable-quickjs',
    libraryCompatibility: { testedVersions: [pkg.version], adapterContract: 1 }, protocol: 'trypane-js-editable-v1',
    engines: { quickjs: '0.32.0' }, toolchain: { node: process.version, esbuild: '0.28.2' }, entry: 'frame.html',
    deployment: { mode: 'isolated-frame', requiredHeaders: ['Content-Security-Policy: exact app origin and reviewed frame/worker policies', 'X-Content-Type-Options: nosniff'] },
    capabilities: javaScriptCapabilities, licenses: [ { path: 'LICENSE', component: 'TryPane source (Apache-2.0)' }, { path: 'NOTICE.md', component: 'TryPane source notices' }, { path: 'QUICKJS-CORE-LICENSE.txt', component: 'quickjs-emscripten-core' }, { path: 'QUICKJS-WASM-LICENSE.txt', component: '@jitl/quickjs-wasmfile-release-sync' } ] };
  await writeFile(join(root, 'metadata.json'), JSON.stringify(metadata));
  const cli = join(installed, 'tools/runtime-manifest-cli.mjs');
  run(process.execPath, [cli, 'create', join(root, 'runner'), join(root, 'metadata.json')], host);
  await writeFile(join(root, 'expectations.json'), JSON.stringify({ libraryVersion: pkg.version, protocol: metadata.protocol, bundleId: metadata.bundleId }));
  run(join(host, 'node_modules/.bin/trypane-runtime-manifest'), ['verify', join(root, 'runner'), join(root, 'expectations.json')], host);
  const runtimeArchive = resolve('dist/package/trypane-javascript-runtime-candidate.tar.gz');
  run('tar', ['-czf', runtimeArchive, '-C', root, 'runner']);
  await writeFile(runtimeArchive + '.sha256', createHash('sha256').update(await readFile(runtimeArchive)).digest('hex') + '  trypane-javascript-runtime-candidate.tar.gz\n');
  const report = { sourceCommit, package: packed[0].filename, version: pkg.version, packedFiles: packed[0].files.length, packageBytes: packed[0].size,
    checks: ['offline tarball install with scripts disabled', 'public ESM exports without DOM', 'TypeScript declarations', 'CSS subpath', 'consumer bundle import closure', 'no runtime binaries/dependencies in npm archive', 'runtime CLI manifest/integrity verification'], browser: 'not run' };
  if (!process.argv.includes('--static-only')) {
    const { chromium } = await import('playwright');
    servers = await createProofServers(root, true);
    browser = await chromium.launch({ ...(process.env.TRYPANE_CHROME_PATH ? { executablePath: process.env.TRYPANE_CHROME_PATH } : {}), args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [], requests = []; page.on('pageerror', error => errors.push(error.message)); page.on('request', req => requests.push(req.url()));
    await page.goto(servers.app.origin + servers.prefix);
    const pane = page.locator('.try-pane');
    const active = new Set();
    page.on('worker', worker => { active.add(worker); worker.on('close', () => active.delete(worker)); });
    const cleanup = async () => {
      await page.waitForFunction(() => document.querySelectorAll('iframe').length === 0);
      for (let attempt = 0; attempt < 100 && (active.size || page.frames().length !== 1); attempt++)
        await new Promise(resolve => setTimeout(resolve, 50));
      assert.equal(active.size, 0, 'Every execution releases its worker');
      assert.equal(page.frames().length, 1, 'Every execution releases its frame');
    };
    const cases = [
      { name: 'arithmetic', source: 'console.log([1,2,3,4,5].reduce((a,b)=>a+b,0));', outcome: 'completed', stdout: '15\n' },
      { name: 'JSON transformation', source: 'const rows=JSON.parse(readAll()); console.log(rows.filter(x=>x.active).map(x=>x.name).join(", "));', stdin: '[{"name":"Amina","active":true},{"name":"Noah","active":false}]', outcome: 'completed', stdout: 'Amina\n' },
      { name: 'Unicode stdin and EOF', source: 'console.log(readLine()); console.log(readAll()); console.log(readLine());', stdin: 'élan\n東京', outcome: 'completed', stdout: 'élan\n東京\nnull\n' },
      { name: 'stderr is not failure', source: 'console.log("ok"); console.error("note");', outcome: 'completed', stdout: 'ok\n', stderr: 'note\n' },
      { name: 'fresh globals setup', source: 'globalThis.privateValue=42;', outcome: 'completed', stdout: '' },
      { name: 'fresh globals isolation', source: 'console.log(typeof privateValue);', outcome: 'completed', stdout: 'undefined\n' },
      { name: 'syntax diagnostic', source: 'const value = ;', outcome: 'script-error', diagnostic: /main\.js|syntax|expect/i },
      { name: 'runtime diagnostic', source: 'throw new Error("consumer failure");', outcome: 'script-error', diagnostic: /consumer failure/ },
      { name: 'no host APIs', source: 'console.log(typeof document,typeof fetch,typeof require,typeof process,typeof Worker,typeof setTimeout);', outcome: 'completed', stdout: 'undefined undefined undefined undefined undefined undefined\n' },
      { name: 'async jobs rejected', source: 'Promise.resolve().then(()=>console.log("late"));', outcome: 'script-error', stdout: '', diagnostic: /Asynchronous jobs/ },
      { name: 'module imports rejected', source: 'import fs from "node:fs";', outcome: 'script-error' },
      { name: 'VM deadline', source: 'while(true){}', outcome: 'timed-out' },
      { name: 'output bound', source: 'console.log("x".repeat(20000));', outcome: 'limit-exceeded', truncated: true },
      { name: 'guest allocation bound', source: 'new ArrayBuffer(32*1024*1024);', outcome: 'script-error', diagnostic: /memory|resource/i },
      { name: 'guest stack bound', source: 'function f(){return 1+f()} f();', outcome: 'script-error', diagnostic: /stack|overflow|recursion/i },
      { name: 'UTF-8 source bound', source: 'é'.repeat(4097), outcome: 'invalid-request' },
      { name: 'UTF-8 stdin bound', source: 'console.log("unused");', stdin: 'é'.repeat(2049), outcome: 'invalid-request' },
      { name: 'recovery', source: 'console.log("Recovered");', outcome: 'completed', stdout: 'Recovered\n' },
    ];
    const acceptance = [];
    async function execute(entry, mode) {
      await page.locator('#source').fill(entry.source);
      await page.locator('#stdin').fill(entry.stdin ?? '');
      if (mode === 'pane') {
        await pane.getByRole('button', { name: 'Run', exact: true }).click();
        await pane.getByRole('status').getByText(entry.outcome, { exact: true }).waitFor();
      } else {
        await page.locator('#programmatic').click();
        await page.locator('#api-status').getByText('succeeded', { exact: true }).waitFor();
      }
      const result = JSON.parse(await (mode === 'pane' ? pane.locator('.try-pane__result') : page.locator('#api-result')).textContent());
      assert.equal(result.outcome, entry.outcome, `${mode}: ${entry.name}`);
      if (entry.stdout !== undefined) assert.equal(result.stdout, entry.stdout, entry.name);
      if (entry.stderr !== undefined) assert.equal(result.stderr, entry.stderr, entry.name);
      if (entry.diagnostic) { assert.match(result.stderr, entry.diagnostic); assert.equal(result.diagnostics[0].phase, 'unknown'); }
      if (entry.truncated !== undefined) assert.equal(result.truncated, entry.truncated);
      if (entry.outcome === 'invalid-request') assert.equal(result.exitCode, null);
      assert(Buffer.byteLength(result.stdout + result.stderr) <= 16384);
      await cleanup();
      return result;
    }
    // Run the entire sequence in each mode so fresh-global checks observe the same owner lifecycle.
    const apiResults = [];
    for (const entry of cases) apiResults.push(await execute(entry, 'api'));
    for (const [index, entry] of cases.entries()) {
      const result = await execute(entry, 'pane');
      assert.deepEqual(result, apiResults[index], `Both entry points preserve the result: ${entry.name}`);
      acceptance.push({ name: entry.name, outcome: result.outcome, modes: ['api', 'pane'] });
    }
    for (const mode of ['api', 'pane']) {
      const source = 'console.log("Running"); while(true){}';
      await page.locator('#source').fill(source); await page.locator('#stdin').fill('retain me');
      if (mode === 'api') {
        await page.locator('#programmatic').click();
        await page.locator('#api-output').getByText('Running', { exact: false }).waitFor();
        await page.locator('#cancel-api').click();
        await page.locator('#api-status').getByText('cancelled', { exact: true }).waitFor();
      } else {
        await pane.getByRole('button', { name: 'Run', exact: true }).click();
        await pane.locator('.try-pane__output').getByText('Running', { exact: false }).waitFor();
        await pane.getByRole('button', { name: 'Cancel', exact: true }).click();
        await pane.getByRole('status').getByText('Cancelled', { exact: true }).waitFor();
      }
      await cleanup();
      assert.equal(await page.locator('#source').inputValue(), source);
      assert.equal(await page.locator('#stdin').inputValue(), 'retain me');
      await execute(cases.at(-1), mode);
      acceptance.push({ name: 'active cancellation retains fields and recovers', modes: [mode] });
    }
    report.javascriptAcceptance = acceptance;
    assert.deepEqual(errors, []); assert(requests.every(url => url.startsWith(servers.app.origin) || url.startsWith(servers.runner.origin)));
    assert.equal(servers.networkRequests(), 0);
    report.browser = await browser.version(); report.checks.push('18-case installed-package pane/API parity', 'syntax/runtime/unsupported behavior', 'UTF-8/CPU/output/VM bounds', 'active cancel retains fields and recovers', 'fresh globals and complete per-run cleanup', 'no external runtime requests');
  }
  await writeFile('dist/package-consumer-report.json', JSON.stringify(report, null, 2) + '\n'); console.log(report);
} finally { await browser?.close(); await servers?.close(); await rm(root, { recursive: true, force: true }); }
