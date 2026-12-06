import assert from 'node:assert/strict';
import test from 'node:test';
import { checkXPathInput, limitXPathResult } from '../runtime/xpath/protocol.mjs';

test('XML guard rejects declarations but preserves declaration-like comments and CDATA', () => {
  const input = { xml: '<!DOCTYPE root><root/>', query: '/root', namespaces: {} };
  assert.match(checkXPathInput(input).message, /DOCTYPE/);
  const safe = { ...input, xml: '<root><!-- <!DOCTYPE test> --><![CDATA[<!DOCTYPE text>]]></root>' };
  assert.equal(checkXPathInput(safe).value.xml, safe.xml);
  assert.equal(checkXPathInput({ ...safe, namespaces: { xml: 'urn:test' } }).status, 'invalid');
  const special = checkXPathInput({ ...safe, namespaces: JSON.parse('{"__proto__":"urn:test"}') });
  assert.equal(Object.getPrototypeOf(special.value.namespaces), null);
  assert.equal(special.value.namespaces.__proto__, 'urn:test');
});
test('bound structured nodes and scalar output without evaluating strings', () => {
  const node = { kind: 'text', name: '', value: '東'.repeat(1200) };
  const output = limitXPathResult({ status: 'nodes', nodes: Array(101).fill(node), truncated: false });
  assert.equal(output.status, 'nodes');
  assert.equal(output.truncated, true);
  assert(output.nodes.length > 0 && output.nodes.length < 100);
  assert.deepEqual(limitXPathResult({ status: 'scalar', kind: 'string', value: '東'.repeat(100000) }), { status: 'limit' });
});
