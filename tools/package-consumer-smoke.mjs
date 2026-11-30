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
  const installed = join(host, 'node_modules/sun-trypane');
  const pkg = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert.equal(pkg.private, true); assert.equal(pkg.license, 'UNLICENSED');
  assert(!pkg.dependencies && !pkg.optionalDependencies && !pkg.peerDependencies, 'No consumer runtime dependencies');
  // Public exports must resolve without repository files or a DOM.
  run(process.execPath, ['--input-type=module', '-e', `for (const name of ['sun-trypane','sun-trypane/core','sun-trypane/pane','sun-trypane/adapters/javascript','sun-trypane/adapters/regex']) await import(name);`], host);
  await copyFile('examples/package-consumer/consumer.ts', join(host, 'consumer.ts'));
  await copyFile('examples/package-consumer/index.html', join(host, 'index.html'));
  await writeFile(join(host, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noEmit: true, lib: ['ES2022', 'DOM'] }, files: ['consumer.ts'] }));
  run(process.execPath, [join(repo, 'node_modules/typescript/bin/tsc'), '-p', join(host, 'tsconfig.json')]);
  const editor = join(host, 'dist/prototype/browser-javascript/editable/editor.js');
  await build({ absWorkingDir: host, entryPoints: ['consumer.ts'], outfile: editor, bundle: true, format: 'esm', platform: 'browser', metafile: true }).then(async result => {
    assert(Object.keys(result.metafile.inputs).every(path => path === 'consumer.ts' || path.startsWith('node_modules/sun-trypane/')), 'Consumer uses only installed public package');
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
    capabilities: javaScriptCapabilities, licenses: [ { path: 'QUICKJS-CORE-LICENSE.txt', component: 'quickjs-emscripten-core' }, { path: 'QUICKJS-WASM-LICENSE.txt', component: '@jitl/quickjs-wasmfile-release-sync' } ] };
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
    await pane.getByRole('button', { name: 'Run', exact: true }).click();
    await pane.getByRole('status').getByText('completed', { exact: true }).waitFor();
    const mounted = JSON.parse(await pane.locator('.try-pane__result').textContent());
    assert.equal(mounted.stdout, '42\n'); assert.equal(mounted.stderr, 'done\n');
    await page.locator('#programmatic').click(); await page.locator('#api-status').getByText('succeeded', { exact: true }).waitFor();
    assert.deepEqual(JSON.parse(await page.locator('#api-result').textContent()), mounted);
    await page.locator('#source').fill('throw new Error("consumer failure");');
    await page.locator('#programmatic').click(); await page.locator('#api-status').getByText('succeeded', { exact: true }).waitFor();
    assert.equal(JSON.parse(await page.locator('#api-result').textContent()).outcome, 'script-error');
    await page.locator('#source').fill('while(true){}'); await page.locator('#programmatic').click();
    await page.waitForFunction(() => document.querySelectorAll('iframe').length > 0);
    await page.locator('#cancel-api').click(); await page.locator('#api-status').getByText('cancelled', { exact: true }).waitFor();
    await page.locator('#source').fill('console.log("Recovered");'); await page.locator('#programmatic').click();
    await page.locator('#api-status').getByText('succeeded', { exact: true }).waitFor();
    assert.equal(JSON.parse(await page.locator('#api-result').textContent()).stdout, 'Recovered\n');
    await page.waitForFunction(() => document.querySelectorAll('iframe').length === 0);
    assert.deepEqual(errors, []); assert(requests.every(url => url.startsWith(servers.app.origin) || url.startsWith(servers.runner.origin)));
    assert.equal(servers.networkRequests(), 0);
    report.browser = await browser.version(); report.checks.push('installed-package pane/API parity', 'script error', 'cancel and recover', 'no external runtime requests');
  }
  await writeFile('dist/package-consumer-report.json', JSON.stringify(report, null, 2) + '\n'); console.log(report);
} finally { await browser?.close(); await servers?.close(); await rm(root, { recursive: true, force: true }); }
