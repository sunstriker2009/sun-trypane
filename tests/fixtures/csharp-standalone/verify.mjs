import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { RunController } from 'trypane';
import { createCSharpLocalAdapter } from 'trypane/adapters/csharp-local';

const corpus = JSON.parse(await readFile(new URL('./codefolio-csharp-corpus.json', import.meta.url)));
assert.equal(corpus.samples.length, 16);
assert.equal(new Set(corpus.samples.map(sample => sample.id)).size, 16);
const root = resolve(process.argv[2]);
const manifest = JSON.parse(await readFile(resolve(root, 'runtime-manifest.json')));
assert.equal(manifest.sourceCommit, process.env.GITHUB_SHA);
const defaultRoot = process.argv[3] ? resolve(process.argv[3]) : null;
const defaultManifest = defaultRoot ? JSON.parse(await readFile(resolve(defaultRoot, 'runtime-manifest.json'))) : null;
if (defaultManifest) {
  assert.equal(defaultManifest.sourceCommit, manifest.sourceCommit);
  assert.deepEqual(defaultManifest.libraryCompatibility, manifest.libraryCompatibility);
}
const npmMeta = JSON.parse(await readFile('node_modules/trypane/package.json'));
assert.equal(npmMeta.name, 'trypane');
assert.equal(npmMeta.version, manifest.libraryCompatibility.testedVersions[0]);
assert.equal(npmMeta.private, true);
assert.equal(npmMeta.license, 'Apache-2.0');
assert.match(await readFile('node_modules/trypane/LICENSE', 'utf8'), /Apache License/);
assert((await readFile('node_modules/trypane/NOTICE.md')).length);
let state;
const runner = new RunController(
  createCSharpLocalAdapter({ runnerPath: resolve(root, manifest.entry) }),
  value => { state = value; },
);
async function execute(source, stdin = '') {
  await runner.start(() => ({ language: 'csharp', source, stdin }));
  assert.equal(state.status, 'succeeded', JSON.stringify(state));
  return state.result;
}
const results = [];
try {
  for (const sample of corpus.samples) {
    const result = await execute(sample.source);
    assert.equal(result.outcome, 'completed', sample.id + ' ' + result.stderr);
    assert.equal(result.stdout, sample.expectedStdout, sample.id);
    results.push(sample.id);
  }
  const independent = await execute([
    '#:package CsvHelper@33.1.0',
    'using System.Globalization;',
    'using CsvHelper;',
    'using var csv = new CsvReader(Console.In, CultureInfo.InvariantCulture);',
    'if (!csv.Read()) throw new InvalidOperationException();',
    'Console.WriteLine(csv.GetField(0));',
    'Console.Error.WriteLine("parsed");',
  ].join('\n'), '"Tokyo, Japan",JP\n');
  assert.equal(independent.outcome, 'completed', independent.stderr);
  assert.equal(independent.stdout, 'Tokyo, Japan\n');
  assert.equal(independent.stderr, 'parsed\n');
  const unsupported = await execute('#:package CsvHelper@33.0.0\nConsole.WriteLine("not run");');
  assert.equal(unsupported.outcome, 'script-error');
  assert.equal(unsupported.stdout, '');
  assert.match(unsupported.stderr, /Unsupported file directive/);
  if (defaultManifest) {
    const defaultRunner = new RunController(
      createCSharpLocalAdapter({ runnerPath: resolve(defaultRoot, defaultManifest.entry) }),
      value => { state = value; },
    );
    try {
      await defaultRunner.start(() => ({
        language: 'csharp', source: '#:package CsvHelper@33.1.0\nConsole.WriteLine("not run");',
      }));
      assert.equal(state.status, 'succeeded', JSON.stringify(state));
      assert.equal(state.result.outcome, 'script-error');
      assert.equal(state.result.stdout, '');
    } finally {
      defaultRunner.dispose();
    }
  }
  const image = manifest.toolchain.image;
  const docker = args => execFileSync('docker', args, { encoding: 'utf8', timeout: 30_000 }).trim();
  const report = {
    sourceCommit: manifest.sourceCommit, codefolioCommit: corpus.sourceCommit,
    bundleVersion: manifest.bundleVersion,
    libraryVersion: manifest.libraryCompatibility.testedVersions[0],
    platform: process.platform + '-' + process.arch,
    sdk: docker(['run', '--rm', '--network=none', '--entrypoint', 'dotnet', image, '--version']),
    imageId: docker(['image', 'inspect', image, '--format', '{{.Id}}']),
    results, independentCsvWithStdinAndStderr: true, unapprovedVersionRejected: true,
    defaultRejectedPackageDirective: Boolean(defaultManifest),
    defaultImageId: defaultManifest ? docker(['image', 'inspect', defaultManifest.toolchain.image, '--format', '{{.Id}}']) : undefined,
    defaultSdk: defaultManifest ? docker(['run', '--rm', '--network=none', '--entrypoint', 'dotnet', defaultManifest.toolchain.image, '--version']) : undefined,
    publicationGuard: npmMeta.private,
  };
  await writeFile('standalone-result.json', JSON.stringify(report, null, 2) + '\n');
  console.log('VERIFIED: 16/16 corpus examples and independent CSV sample passed with no TryPane checkout; unapproved package version rejected. SDK ' + report.sdk + '.');
} finally {
  runner.dispose();
}
