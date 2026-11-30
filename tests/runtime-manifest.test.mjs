import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createManifest, verifyManifest } from '../tools/runtime-manifest.mjs';
const description = {
  schemaVersion: 1, bundleId: 'test-script', bundleVersion: '1.0.0', sourceCommit: 'a'.repeat(40), buildVariant: 'editable',
  libraryCompatibility: { testedVersions: ['0.2.0-dev.0'], adapterContract: 1 }, protocol: 'test-v1',
  engines: { test: '1.0.0' }, toolchain: { test: '1.0.0' }, entry: 'worker.mjs',
  deployment: { mode: 'worker', requiredHeaders: ['X-Content-Type-Options: nosniff'] },
  capabilities: { kind: 'script', language: 'test', limits: [{ resource: 'source', value: 100, unit: 'utf8-bytes', scope: 'source' }] },
  licenses: [{ path: 'LICENSE.txt', component: 'test-engine' }],
};
async function fixture(work) {
  const root = await mkdtemp(join(tmpdir(), 'trypane-manifest-'));
  try { await writeFile(join(root, 'worker.mjs'), 'export const answer = 42;'); await writeFile(join(root, 'LICENSE.txt'), 'test license'); await work(root); }
  finally { await rm(root, { recursive: true, force: true }); }
}
test('runtime verification rejects tampered, extra and missing assets and incompatible consumers', async () => fixture(async root => {
  await createManifest(root, description);
  await verifyManifest(root, { libraryVersion: '0.2.0-dev.0', protocol: 'test-v1', bundleId: 'test-script' });
  await assert.rejects(verifyManifest(root, { libraryVersion: '9.0.0' }), /library version/);
  await assert.rejects(verifyManifest(root, { protocol: 'other' }), /protocol/);
  const original = await readFile(join(root, 'worker.mjs'));
  await writeFile(join(root, 'worker.mjs'), 'export const answer = 43;');
  await assert.rejects(verifyManifest(root), /integrity mismatch/);
  await writeFile(join(root, 'worker.mjs'), original);
  await writeFile(join(root, 'extra.mjs'), 'unexpected');
  await assert.rejects(verifyManifest(root), /integrity mismatch/);
  await rm(join(root, 'extra.mjs')); await rm(join(root, 'LICENSE.txt'));
  await assert.rejects(verifyManifest(root), /integrity mismatch/);
}));
test('manifest validation rejects traversal, duplicate records, unsupported schemas and symlinks', async () => fixture(async root => {
  await assert.rejects(createManifest(root, { ...description, entry: '../worker.mjs' }), /asset path/);
  const manifest = await createManifest(root, description);
  const file = join(root, 'runtime-manifest.json');
  await writeFile(file, JSON.stringify({ ...manifest, assets: [...manifest.assets, manifest.assets[0]] }));
  await assert.rejects(verifyManifest(root), /Duplicate/);
  await writeFile(file, JSON.stringify({ ...manifest, schemaVersion: 2 }));
  await assert.rejects(verifyManifest(root), /schema/);
  await writeFile(file, JSON.stringify(manifest));
  await symlink(join(root, 'worker.mjs'), join(root, 'linked.mjs'));
  await assert.rejects(verifyManifest(root), /Symbolic/);
  await rm(join(root, 'linked.mjs'));
  // JSON property order must not change the integrity result.
  manifest.assets = manifest.assets.map(({ path, size, sha256 }) => ({ sha256, size, path }));
  await writeFile(file, JSON.stringify(manifest)); await verifyManifest(root);
}));
