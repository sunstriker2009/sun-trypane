import assert from 'node:assert/strict';
import test from 'node:test';

let onMessage;
const messages = [];
globalThis.self = {
  addEventListener(name, handler) { assert.equal(name, 'message'); onMessage = handler; },
  postMessage(message) { messages.push(message); },
};
await import('../runtime/javascript-regex/regex-worker.mjs');

function run(pattern, text, mode = 'first') {
  onMessage({ data: { id: 7, pattern, text, mode } });
  const { id, result } = messages.pop();
  assert.equal(id, 7);
  return result;
}

test('JavaScript Regex worker reports readiness and validates patterns only', () => {
  assert.deepEqual(messages.shift(), { status: 'ready' });
  assert.equal(run('(?<word>abc)', '', 'validate').status, 'valid');
  assert.equal(run('(', '', 'validate').status, 'invalid');
  assert.equal(run('x', 'x', 'anything-else').status, 'error');
  assert.equal(run('x', 'x'.repeat(10001)).status, 'limit');
});

test('preserves UTF-16 positions and unmatched named and numbered captures', () => {
  assert.deepEqual(run('(?<word>abc)([0-9]+)?', '🙂 abc').matches, [
    { index: 3, text: 'abc', groups: ['abc', null], named: [{ name: 'word', value: 'abc' }] },
  ]);
  assert.deepEqual(run('(?=a)', 'banana', 'all').matches.map(({ index }) => index), [1, 3, 5]);
  assert.equal(run('x', '🙂').status, 'no-match');
});

test('counts matches correctly and bounds oversized captures', () => {
  assert.equal(run('x', 'x'.repeat(100), 'all').truncated, undefined);
  const result = run('x', 'x'.repeat(101), 'all');
  assert.equal(result.matches.length, 100);
  assert.equal(result.truncated, true);
  // Captures overlap: this would otherwise copy the input for each group.
  assert.equal(run('('.repeat(110) + '.+' + ')'.repeat(110), 'a'.repeat(10000)).status, 'limit');
});
