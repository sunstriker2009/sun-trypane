import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const manifestName = 'runtime-manifest.json';
const semver = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
function requireValue(condition, message) { if (!condition) throw new Error(message); }
function relativePath(value) {
  requireValue(typeof value === 'string' && /^[A-Za-z0-9._/-]+$/.test(value) &&
    !value.split('/').some(part => !part || part === '.' || part === '..'), 'Invalid asset path');
  return value;
}
function text(value) { return typeof value === 'string' && value.length > 0; }
function metadata(value) {
  requireValue(value && value.schemaVersion === 1, 'Unsupported manifest schema');
  for (const key of ['bundleId', 'bundleVersion', 'buildVariant', 'protocol']) requireValue(text(value[key]), `Missing ${key}`);
  requireValue(semver.test(value.bundleVersion) && /^[a-f0-9]{40}$/.test(value.sourceCommit), 'Invalid version or source identity');
  requireValue(value.libraryCompatibility?.adapterContract === 1 &&
    Array.isArray(value.libraryCompatibility.testedVersions) && value.libraryCompatibility.testedVersions.length > 0 &&
    value.libraryCompatibility.testedVersions.every(version => typeof version === 'string' && semver.test(version)), 'Invalid library compatibility');
  for (const key of ['engines', 'toolchain']) requireValue(value[key] && typeof value[key] === 'object' && !Array.isArray(value[key]) &&
    Object.keys(value[key]).length > 0 && Object.values(value[key]).every(text), `Invalid ${key}`);
  requireValue(['worker', 'isolated-frame', 'local-cli'].includes(value.deployment?.mode), 'Invalid deployment mode');
  relativePath(value.entry);
  requireValue(Array.isArray(value.deployment.requiredHeaders) && value.deployment.requiredHeaders.every(text), 'Missing header requirements');
  requireValue(['script', 'compile-only', 'operation'].includes(value.capabilities?.kind) && text(value.capabilities?.language), 'Invalid capabilities');
  requireValue(Array.isArray(value.capabilities.limits) && value.capabilities.limits.length > 0 &&
    value.capabilities.limits.every(limit => text(limit.resource) && Number.isFinite(limit.value) && limit.value > 0 &&
      ['utf8-bytes', 'utf16-code-units', 'bytes', 'milliseconds'].includes(limit.unit) && text(limit.scope)), 'Invalid scoped limits');
  requireValue(Array.isArray(value.licenses) && value.licenses.length > 0, 'Missing licenses');
  for (const license of value.licenses) { relativePath(license.path); requireValue(text(license.component), 'Missing license component'); }
  return value;
}
async function inventory(root, prefix = '') {
  const records = [];
  for (const name of (await readdir(join(root, prefix))).sort()) {
    const path = prefix ? `${prefix}/${name}` : name;
    relativePath(path);
    const stat = await lstat(join(root, path));
    requireValue(!stat.isSymbolicLink(), 'Symbolic links are not supported');
    if (stat.isDirectory()) records.push(...await inventory(root, path));
    else {
      requireValue(stat.isFile(), 'Only regular files are supported');
      if (path === manifestName) continue;
      const bytes = await readFile(join(root, path));
      records.push({ path, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    }
  }
  return records;
}
function validateEntries(manifest) {
  const seen = new Set();
  requireValue(Array.isArray(manifest.assets) && manifest.assets.length > 0, 'Missing assets');
  for (const asset of manifest.assets) {
    relativePath(asset.path);
    requireValue(asset.path !== manifestName && !seen.has(asset.path), 'Duplicate or recursive asset'); seen.add(asset.path);
    requireValue(Number.isSafeInteger(asset.size) && asset.size >= 0 && /^[a-f0-9]{64}$/.test(asset.sha256), 'Invalid asset digest or size');
  }
  requireValue(seen.has(manifest.entry), 'Missing entry asset');
  for (const license of manifest.licenses) requireValue(seen.has(license.path), 'Missing license asset');
}

export async function createManifest(directory, description) {
  const root = await realpath(directory);
  const value = metadata(description);
  const manifest = { ...value, assets: await inventory(root) };
  validateEntries(manifest);
  await writeFile(join(root, manifestName), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  return manifest;
}
export async function verifyManifest(directory, expected = {}) {
  const root = await realpath(directory);
  const stat = await lstat(join(root, manifestName));
  requireValue(stat.isFile() && !stat.isSymbolicLink(), 'Invalid manifest file');
  const manifest = metadata(JSON.parse(await readFile(join(root, manifestName), 'utf8')));
  validateEntries(manifest);
  for (const [key, value] of Object.entries(expected)) {
    if (key === 'libraryVersion') requireValue(manifest.libraryCompatibility.testedVersions.includes(value), 'Unsupported library version');
    else { requireValue(['protocol', 'bundleId'].includes(key), 'Unknown expectation'); requireValue(manifest[key] === value, `Incompatible ${key}`); }
  }
  const actual = await inventory(root);
  const wanted = [...manifest.assets].sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const found = [...actual].sort((a, b) => a.path.localeCompare(b.path, 'en'));
  requireValue(wanted.length === found.length && wanted.every((asset, index) => asset.path === found[index].path && asset.size === found[index].size && asset.sha256 === found[index].sha256), 'Runtime asset inventory or integrity mismatch');
  return manifest;
}
