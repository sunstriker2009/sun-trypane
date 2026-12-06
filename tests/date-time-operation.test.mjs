import assert from 'node:assert/strict';
import test from 'node:test';
import { runDateJavaScript as run } from '../runtime/date-time/javascript.mjs';

test('fixed dates validate the calendar and preserve UTC and named zones', () => {
  assert.equal(run('parse-date', '29/02/2024', ''), '2024-02-29');
  assert.equal(run('parse-date', '29/02/2025', ''), null);
  assert.equal(run('format-date', '2026-01-01T02:30:00Z', ''), '2026-01-01');
  assert.equal(run('utc-to-zone', '2026-01-01T02:30:00Z', 'Etc/UTC'), '2026-01-01T02:30:00+00:00');
  assert.equal(run('utc-to-zone', '2026-01-01T02:30:00Z', 'Asia/Tokyo'), '2026-01-01T11:30:00+09:00');
  assert.equal(run('utc-to-zone', '2026-03-08T06:59:59Z', 'America/Toronto'), '2026-03-08T01:59:59-05:00');
  assert.equal(run('utc-to-zone', '2026-03-08T07:00:00Z', 'America/Toronto'), '2026-03-08T03:00:00-04:00');
});
