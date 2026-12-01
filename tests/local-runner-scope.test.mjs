import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { detectRunners, selectRunners } from '../.github/scripts/local-runner-scope.mjs';

const all = { csharp: true, go: true, javascript: true, python: true };
const csharpGo = { csharp: true, go: true, javascript: false, python: false };
const javascript = { csharp: false, go: false, javascript: true, python: false };
const csharp = { csharp: true, go: false, javascript: false, python: false };
const go = { csharp: false, go: true, javascript: false, python: false };
const event = { event: 'pull_request', base: 'a'.repeat(40), head: 'b'.repeat(40) };

test('language-specific changes select only that Docker runner', () => {
  assert.deepEqual(selectRunners(['prototype/csharp/run.mjs']), csharp);
  assert.deepEqual(selectRunners(['prototype/go/editor.ts']), go);
  assert.deepEqual(selectRunners(['prototype/javascript/editor.ts']), javascript);
  assert.deepEqual(selectRunners(['prototype/python/run.mjs']), { ...go, go: false, python: true });
  assert.deepEqual(selectRunners(['prototype/javascript/run.mjs', 'prototype/go/run.mjs']), { ...go, javascript: true, python: false });
  assert.deepEqual(selectRunners(['prototype/csharp/run.mjs', 'prototype/go/run.mjs']), csharpGo);
});

test('shared code, CI, dependencies and unknown inputs run all suites', () => {
  for (const path of ['src/pane.ts', 'prototype/container-runner.mjs', 'prototype/snippet-limits.mjs',
    'prototype/local-editor-smoke.mjs', 'demo/demo.css', 'tsconfig.json', 'package-lock.json',
    '.github/workflows/local-runners.yml', '.github/scripts/local-runner-scope.mjs', 'new-build-input.json']) {
    assert.deepEqual(selectRunners([path]), all, path);
  }
});

test('documentation accompanying a language change does not enable the other runner', () => {
  assert.deepEqual(selectRunners(['prototype/csharp/execute.sh', 'README.md', 'docs/CI.md']), csharp);
});

test('empty or unexpected documentation-only dispatch does not silently skip all tests', () => {
  assert.deepEqual(selectRunners([]), all);
  assert.deepEqual(selectRunners(['README.md']), all);
});

test('manual dispatch supports all runners and each language', () => {
  assert.deepEqual(detectRunners({ event: 'workflow_dispatch' }), all);
  assert.deepEqual(detectRunners({ event: 'workflow_dispatch', language: 'csharp' }), csharp);
  assert.deepEqual(detectRunners({ event: 'workflow_dispatch', language: 'go' }), go);
  assert.deepEqual(detectRunners({ event: 'workflow_dispatch', language: 'javascript' }), javascript);
  assert.deepEqual(detectRunners({ event: 'workflow_dispatch', language: 'python' }), { ...go, go: false, python: true });
  assert.throws(() => detectRunners({ event: 'workflow_dispatch', language: 'unknown' }));
});

test('missing, zero or invalid revisions fall back to all suites', () => {
  for (const base of ['', '0'.repeat(40), 'not-a-sha']) {
    assert.deepEqual(detectRunners({ ...event, base }, () => { throw new Error('must not diff'); }), all);
  }
});

test('failed Git diff falls back to all suites', () => {
  assert.deepEqual(detectRunners(event, () => { throw new Error('unavailable revision'); }), all);
});

test('a rename between language directories covers both old and new paths', () => {
  assert.deepEqual(detectRunners(event, () => ['prototype/csharp/old.ts', 'prototype/go/new.ts']), csharpGo);
});

test('real Git diff includes deleted paths and handles spaces without shell evaluation', () => {
  const root = mkdtempSync(join(tmpdir(), 'trypane-ci-'));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
  try {
    git('init', '-q');
    git('config', 'user.name', 'CI test');
    git('config', 'user.email', 'ci@example.invalid');
    mkdirSync(join(root, 'prototype/csharp'), { recursive: true });
    const source = join(root, 'prototype/csharp/file with spaces.ts');
    writeFileSync(source, 'old');
    git('add', '.'); git('commit', '-qm', 'base');
    const base = git('rev-parse', 'HEAD');
    unlinkSync(source);
    mkdirSync(join(root, 'prototype/go'), { recursive: true });
    writeFileSync(join(root, 'prototype/go/file.ts'), 'new');
    git('add', '-A'); git('commit', '-qm', 'head');
    const head = git('rev-parse', 'HEAD');
    const helper = fileURLToPath(new URL('../.github/scripts/local-runner-scope.mjs', import.meta.url));
    const output = execFileSync(process.execPath, [helper], { cwd: root, encoding: 'utf8',
      env: { ...process.env, EVENT_NAME: 'pull_request', BASE_SHA: base, HEAD_SHA: head, GITHUB_OUTPUT: '' } });
    assert.match(output, /csharp=true/);
    assert.match(output, /go=true/);
    assert.match(output, /javascript=false/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
