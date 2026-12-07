import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { cSharpLocalCapabilities } from '../src/adapters/csharp-local.mjs';
import { createManifest, verifyManifest } from './runtime-manifest.mjs';

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 120_000 });
const out = resolve('dist/csharp-csvhelper-candidate');
const root = await mkdtemp(join(tmpdir(), 'trypane-csharp-rehearsal-'));
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const handoff = 'CSHARP-RELEASE-HANDOFF.md';
const baseFiles = ['Dockerfile', 'execute.sh', 'NuGet.Config', 'run.mjs', 'Snippet.csproj'];
const profiles = [
  { bundleId: 'csharp-local', bundleVersion: '0.1.1', profile: 'prototype/csharp', files: baseFiles,
    image: 'trypane-csharp-prototype:local-v2', variant: 'docker-cli-ipc-v1' },
  { bundleId: 'csharp-local-csvhelper', bundleVersion: '0.1.0', profile: 'prototype/csharp/csvhelper',
    files: [...baseFiles, 'build.sh', 'NOTICE.md', 'packages.lock.json'],
    image: 'trypane-csharp-prototype:csvhelper-33.1.0', variant: 'docker-cli-ipc-offline-csvhelper-v1',
    csvhelper: '33.1.0' },
];

try {
  assert.equal(pkg.private, true, 'This rehearsal requires the npm publication guard');
  await mkdir(out, { recursive: true });
  const [packed] = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', out]));
  assert.equal(packed.name, pkg.name);
  assert.equal(packed.version, pkg.version);
  for (const path of ['LICENSE', 'NOTICE.md']) assert(packed.files.some(file => file.path === path), 'Missing npm package ' + path);
  const sourceCommit = run('git', ['rev-parse', 'HEAD']).trim();
  const files = [packed.filename, handoff];
  await copyFile('docs/' + handoff, join(out, handoff));
  for (const profile of profiles) {
    const { bundleId, bundleVersion, image, variant, csvhelper } = profile;
    const runtime = join(root, bundleId);
    await mkdir(join(runtime, profile.profile), { recursive: true });
    for (const path of ['LICENSE', 'NOTICE.md', 'prototype/container-runner.mjs', 'prototype/snippet-limits.mjs',
      ...profile.files.map(file => join(profile.profile, file))]) {
      await copyFile(path, join(runtime, path));
    }
    if (csvhelper) await copyFile('docs/CSHARP-CSVHELPER-CANDIDATE.md', join(runtime, 'README.md'));
    await createManifest(runtime, {
      schemaVersion: 1, bundleId, bundleVersion, sourceCommit, buildVariant: variant,
      protocol: 'trypane-local-result-v1',
      libraryCompatibility: { testedVersions: [pkg.version], adapterContract: 1 },
      engines: { dotnet: '10.0-noble SDK base tag', ...(csvhelper ? { csvhelper } : {}) },
      toolchain: { node: process.version, image },
      entry: join(profile.profile, 'run.mjs'), deployment: { mode: 'local-cli', requiredHeaders: [] },
      capabilities: cSharpLocalCapabilities,
      licenses: [
        { path: 'LICENSE', component: csvhelper ? 'TryPane and CsvHelper (Apache-2.0)' : 'TryPane (Apache-2.0)' },
        { path: 'NOTICE.md', component: 'TryPane source notices; SDK base image separately obtained' },
        ...(csvhelper ? [{ path: join(profile.profile, 'NOTICE.md'), component: 'CsvHelper 33.1.0 attribution' }] : []),
      ],
    });
    await verifyManifest(runtime, { bundleId, libraryVersion: pkg.version, protocol: 'trypane-local-result-v1' });
    const archive = 'trypane-' + bundleId + '-runtime-' + bundleVersion + '.tar.gz';
    run('tar', ['-czf', join(out, archive), '-C', runtime, '.']);
    files.push(archive);
  }
  const checksums = [];
  for (const file of files) {
    const digest = createHash('sha256').update(await readFile(join(out, file))).digest('hex');
    checksums.push(digest + '  ' + file);
  }
  await writeFile(join(out, 'SHA256SUMS'), checksums.join('\n') + '\n');
  console.log('Built C# rehearsal handoff in ' + out);
} finally {
  await rm(root, { recursive: true, force: true });
}
