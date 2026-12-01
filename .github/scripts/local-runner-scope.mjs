import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const allRunners = () => ({ csharp: true, go: true, javascript: true, python: true });

export function selectRunners(paths) {
  const selected = { csharp: false, go: false, javascript: false, python: false };
  for (const path of paths) {
    if (path.startsWith('prototype/csharp/')) selected.csharp = true;
    else if (path.startsWith('prototype/go/')) selected.go = true;
    else if (path.startsWith('prototype/python/')) selected.python = true;
    else if (path.startsWith('prototype/javascript/')) selected.javascript = true;
    else if (path === 'README.md' || (path.startsWith('docs/') && path.endsWith('.md'))) continue;
    else return allRunners(); // Shared or unfamiliar inputs receive every runner suite.
  }
  return Object.values(selected).some(Boolean) ? selected : allRunners();
}

export function detectRunners({ event, language = 'all', base = '', head = '' }, diff = changedFiles) {
  if (event === 'workflow_dispatch') {
    if (!['all', 'csharp', 'go', 'javascript', 'python'].includes(language)) throw new Error('Unknown runner selection');
    return Object.fromEntries(['csharp', 'go', 'javascript', 'python'].map(runner => [runner, language === 'all' || language === runner]));
  }
  const valid = sha => /^(?:[a-f\d]{40}|[a-f\d]{64})$/i.test(sha) && !/^0+$/.test(sha);
  if (!valid(base) || !valid(head)) return allRunners();
  try {
    return selectRunners(diff(base, head));
  } catch {
    console.warn('Changed inputs unavailable; checking all local runners.');
    return allRunners();
  }
}

function changedFiles(base, head) {
  return execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base, head],
    { encoding: 'utf8', timeout: 30000 }).split('\0').filter(Boolean);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const selected = detectRunners({ event: process.env.EVENT_NAME, language: process.env.RUNNER_LANGUAGE || 'all',
    base: process.env.BASE_SHA, head: process.env.HEAD_SHA });
  const output = Object.entries(selected).map(([key, value]) => `${key}=${value}\n`).join('');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, output);
  process.stdout.write(output);
}
