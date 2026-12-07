import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { cSharpLocalCapabilities } from '../src/adapters/csharp-local.mjs';
import { createManifest, verifyManifest } from './runtime-manifest.mjs';

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 120_000 });
const out = resolve('dist/csharp-csvhelper-candidate');
const bundleId = 'csharp-local-csvhelper';
const bundleVersion = '0.1.0';
const root = await mkdtemp(join(tmpdir(), 'trypane-csvhelper-candidate-'));
const profile = 'prototype/csharp/csvhelper';
try {
  await mkdir(out, { recursive: true });
  const [packed] = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', out]));
  await mkdir(join(root, profile), { recursive: true });
  const paths = [
    'LICENSE', 'NOTICE.md', 'prototype/container-runner.mjs', 'prototype/snippet-limits.mjs',
    ...['build.sh', 'Dockerfile', 'execute.sh', 'NuGet.Config', 'NOTICE.md', 'packages.lock.json', 'run.mjs', 'Snippet.csproj']
      .map(file => join(profile, file)),
  ];
  for (const path of paths) await copyFile(path, join(root, path));
  await copyFile('docs/CSHARP-CSVHELPER-CANDIDATE.md', join(root, 'README.md'));
  const entry = join(profile, 'run.mjs');
  await createManifest(root, {
    schemaVersion: 1, bundleId, bundleVersion,
    sourceCommit: run('git', ['rev-parse', 'HEAD']).trim(),
    buildVariant: 'docker-cli-ipc-offline-csvhelper-v1',
    protocol: 'trypane-local-result-v1',
    libraryCompatibility: { testedVersions: [packed.version], adapterContract: 1 },
    engines: { dotnet: '10.0-noble SDK base tag', csvhelper: '33.1.0' },
    toolchain: { node: process.version, image: 'trypane-csharp-prototype:csvhelper-33.1.0' },
    entry, deployment: { mode: 'local-cli', requiredHeaders: [] },
    capabilities: cSharpLocalCapabilities,
    licenses: [
      { path: 'LICENSE', component: 'TryPane and CsvHelper (Apache-2.0)' },
      { path: 'NOTICE.md', component: 'TryPane source notices; SDK base image separately obtained' },
      { path: join(profile, 'NOTICE.md'), component: 'CsvHelper 33.1.0 attribution' },
    ],
  });
  await verifyManifest(root, { bundleId, libraryVersion: packed.version, protocol: 'trypane-local-result-v1' });
  const archive = 'trypane-' + bundleId + '-runtime-' + bundleVersion + '.tar.gz';
  run('tar', ['-czf', join(out, archive), '-C', root, '.']);
  const checksums = [];
  for (const file of [packed.filename, archive]) {
    const digest = createHash('sha256').update(await readFile(join(out, file))).digest('hex');
    checksums.push(digest + '  ' + file);
  }
  await writeFile(join(out, 'SHA256SUMS'), checksums.join('\n') + '\n');
  console.log('Built npm and standalone CsvHelper runtime candidates in ' + out);
} finally {
  await rm(root, { recursive: true, force: true });
}
