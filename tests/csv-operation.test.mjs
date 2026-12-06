import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCsv } from '../runtime/csv/parser.mjs';

test('fixed CSV parser preserves quoted values, multiline records, and empty fields', () => {
  assert.deepEqual(parseCsv('id,note,extra\n42,"City, Country",\n43,"She said ""hi""\n\nNext"'), [
    ['id', 'note', 'extra'], ['42', 'City, Country', ''], ['43', 'She said "hi"\n\nNext'],
  ]);
  assert.deepEqual(parseCsv('\n'), []);
  assert.deepEqual(parseCsv('""'), [['']]);
  assert.throws(() => parseCsv('a,"unterminated'), SyntaxError);
});
