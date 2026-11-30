#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { createManifest, verifyManifest } from './runtime-manifest.mjs';
try {
  const [command, root, input, ...extra] = process.argv.slice(2);
  if (!root || extra.length || !['create', 'verify'].includes(command) || (command === 'create' && !input))
    throw new Error('Usage: trypane-runtime-manifest create ROOT METADATA.json | verify ROOT [EXPECTATIONS.json]');
  const value = input ? JSON.parse(await readFile(input, 'utf8')) : {};
  const manifest = command === 'create' ? await createManifest(root, value) : await verifyManifest(root, value);
  console.log(`${command}: ${manifest.bundleId}@${manifest.bundleVersion} (${manifest.assets.length} assets)`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
