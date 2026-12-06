import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const corpus = JSON.parse(await readFile(new URL('../tests/fixtures/codefolio-csharp-corpus.json', import.meta.url)));
assert.equal(corpus.samples.length, 16);
assert.equal(new Set(corpus.samples.map(s => s.id)).size, 16);
const run = (command, args, cwd = process.cwd()) =>
  execFileSync(command, args, { cwd, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] });
const outputDir = resolve('dist/audit');
await mkdir(outputDir, { recursive: true });
const root = await mkdtemp(join(tmpdir(), 'trypane-codefolio-audit-'));
const image = 'trypane-csharp-prototype:local-v2';
const records = [], profileRecords = [];
const profileImage = 'trypane-csharp-prototype:csvhelper-33.1.0';

try {
  const [pack] = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', root]));
  const host = join(root, 'consumer');
  await mkdir(host);
  await writeFile(join(host, 'package.json'), '{"type":"module","private":true}');
  run('npm', ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', join(root, pack.filename)], host);

  const runtime = join(root, 'runtime');
  await mkdir(join(runtime, 'csharp'), { recursive: true });
  for (const filename of ['container-runner.mjs', 'snippet-limits.mjs']) {
    await copyFile('prototype/' + filename, join(runtime, filename));
  }
  for (const filename of ['run.mjs', 'Dockerfile', 'execute.sh', 'Snippet.csproj', 'NuGet.Config']) {
    await copyFile('prototype/csharp/' + filename, join(runtime, 'csharp', filename));
  }
  const core = join(host, 'node_modules/trypane');
  const { RunController } = await import(pathToFileURL(join(core, 'dist/src/index.js')).href);
  const { createCSharpLocalAdapter } = await import(pathToFileURL(join(core, 'src/adapters/csharp-local.mjs')).href);
  const runnerPath = join(runtime, 'csharp/run.mjs');
  const profilePath = join(runtime, 'csharp/csvhelper/run.mjs');
  await mkdir(join(runtime, 'csharp/csvhelper'));
  await copyFile('prototype/csharp/csvhelper/run.mjs', profilePath);
  let state, onStarted;
  const makeController = runnerPath => new RunController(createCSharpLocalAdapter({ runnerPath }), value => { state = value; },
    entry => { if (entry.stream === 'stdout' && entry.text.includes('audit started')) onStarted?.(); });
  let controller = makeController(runnerPath);

  async function execute(source, stdin = '') {
    await controller.start(() => ({ language: 'csharp', source, stdin }));
    assert.equal(state.status, 'succeeded', JSON.stringify(state));
    return state.result;
  }

  try {
    const control = await execute('Console.WriteLine(int.Parse(Console.ReadLine()!) + int.Parse(Console.ReadLine()!)); Console.Error.WriteLine("control");', '2\n3\n');
    assert.equal(control.outcome, 'completed');
    assert.equal(control.stdout, '5\n');
    assert.equal(control.stderr, 'control\n');

    for (const sample of corpus.samples) {
      const result = await execute(sample.source);
      const expectation = sample.expectedDependencyRejection ? 'dependency rejection' : 'expected output';
      const matched = sample.expectedDependencyRejection
        ? result.outcome === 'script-error' && /CS9298|CS1024|CsvHelper/.test(result.stderr)
        : result.outcome === 'completed' && result.stdout === sample.expectedStdout;
      records.push({ id: sample.id, expectation, outcome: result.outcome, matched, exitCode: result.exitCode,
        stdout: result.stdout, stderr: result.stderr, diagnostics: result.diagnostics });
      console.log(sample.id + ': ' + result.outcome + (matched ? ' (as expected)' : ' (unexpected)'));
    }

    controller.dispose();
    controller = makeController(profilePath);
    for (const sample of corpus.samples) {
      const result = await execute(sample.source);
      const matched = result.outcome === 'completed' && result.stdout === sample.expectedStdout;
      profileRecords.push({ id: sample.id, outcome: result.outcome, matched, exitCode: result.exitCode,
        stdout: result.stdout, stderr: result.stderr, diagnostics: result.diagnostics });
      console.log('CsvHelper profile ' + sample.id + ': ' + result.outcome + (matched ? ' (expected output)' : ' (unexpected)'));
    }
    for (const directive of ['#:package CsvHelper@33.0.0', '#:package Newtonsoft.Json@13.0.3']) {
      const result = await execute(directive + '\nConsole.WriteLine("should not run");');
      assert.equal(result.outcome, 'script-error');
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /Unsupported file directive/);
    }
    const crlf = await execute('#:package CsvHelper@33.1.0\r\nusing CsvHelper;\r\nConsole.WriteLine(typeof(CsvParser).Name);');
    assert.equal(crlf.outcome, 'completed');
    assert.equal(crlf.stdout, 'CsvParser\n');

    const started = new Promise(resolve => { onStarted = resolve; });
    const active = controller.start(() => ({
      language: 'csharp', source: 'Console.WriteLine("audit started"); System.Threading.Thread.Sleep(5000);',
    }));
    await Promise.race([started, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('Cancellation control did not enter')), 45000); timer.unref(); })]);
    controller.cancel();
    await active;
    assert.equal(state.status, 'cancelled');
    const retry = await execute('Console.WriteLine("recovered");');
    assert.equal(retry.outcome, 'completed');
    assert.equal(retry.stdout, 'recovered\n');

    const report = {
      codefolioCommit: corpus.sourceCommit,
      trypaneCommit: run('git', ['rev-parse', 'HEAD']).trim(),
      package: pack.filename,
      packageIntegrity: pack.integrity,
      sdk: run('docker', ['run', '--rm', '--network=none', '--entrypoint', 'dotnet', image, '--version']).trim(),
      image: run('docker', ['image', 'inspect', image, '--format', '{{.Id}}']).trim(),
      profileImage: run('docker', ['image', 'inspect', profileImage, '--format', '{{.Id}}']).trim(),
      profilePackage: 'CsvHelper@33.1.0',
      controls: ['numeric preset stdin', 'separate stderr', 'profile cancellation and recovery',
        'unapproved package and version rejection', 'exact CRLF marker'],
      records, profileRecords,
    };
    await writeFile(join(outputDir, 'codefolio-csharp-local.json'), JSON.stringify(report, null, 2) + '\n');
    const successes = records.filter(r => r.matched && r.expectation === 'expected output').length;
    const blocked = records.filter(r => r.matched && r.expectation === 'dependency rejection').length;
    const profileSuccesses = profileRecords.filter(r => r.matched).length;
    if (process.env.GITHUB_STEP_SUMMARY) {
      const rows = records.map((r, index) => '| `' + r.id + '` | ' + r.outcome + ' | ' + (profileRecords[index].matched ? 'Expected output' : 'Unexpected') + ' |');
      await appendFile(process.env.GITHUB_STEP_SUMMARY, [
        '### CodeFolio C# local adapter audit',
        '', successes + '/16 default outputs; ' + blocked + ' expected default dependency rejections; ' + profileSuccesses + '/16 CsvHelper profile outputs. .NET SDK ' + report.sdk + '.',
        '', '| Example | Package-free outcome | CsvHelper profile |', '| --- | --- | --- |', ...rows, '',
      ].join('\n'));
    }
    assert.equal(successes, 13, 'SDK-only examples must produce expected output');
    assert.equal(blocked, 3, 'CSV examples require a package unavailable in this profile');
    assert.equal(profileSuccesses, 16, 'The pinned CsvHelper profile must pass all 16 examples');
    console.log('VERIFIED: default 13/16 with 3 dependency rejections; CsvHelper profile 16/16. Unapproved package and version rejected; cancellation and recovery passed.');
  } finally { controller.dispose(); }
} finally { await rm(root, { recursive: true, force: true }); }
