export const maxXmlLength = 20_000;
export const maxQueryLength = 1_000;
export const maxResults = 100;
export const maxNodePreview = 1_200;
const maxResultBytes = 196_608;
const encoder = new TextEncoder();

const invalid = message => ({ status: 'invalid', message });

export function checkXPathInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return invalid('Enter valid XPath input.');
  const { xml, query, namespaces } = input;
  if (typeof xml !== 'string' || !xml.trim() || xml.length > maxXmlLength) {
    return invalid('Enter XML up to 20,000 characters.');
  }
  if (typeof query !== 'string' || !query.trim() || query.length > maxQueryLength) {
    return invalid('Enter an XPath expression up to 1,000 characters.');
  }
  // Reject declarations before giving any browser or worker parser the document.
  const markup = xml.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>/g, '');
  if (/<!DOCTYPE\b/.test(markup)) return invalid('DOCTYPE declarations are disabled.');
  if (!namespaces || typeof namespaces !== 'object' || Array.isArray(namespaces)) {
    return invalid('Enter valid namespace bindings.');
  }
  const bindings = Object.create(null);
  let length = 0;
  for (const [prefix, uri] of Object.entries(namespaces)) {
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(prefix) || prefix === 'xmlns' || prefix === 'xml' ||
        typeof uri !== 'string' || !/^\S+$/.test(uri)) {
      return invalid('Enter valid namespace bindings.');
    }
    length += prefix.length + uri.length;
    if (length > 2_000) return invalid('The namespace bindings are too long.');
    bindings[prefix] = uri;
  }
  return { value: { xml, query: query.trim(), namespaces: bindings } };
}

export function limitXPathResult(result) {
  if (!result || typeof result !== 'object') return { status: 'error' };
  if (result.status === 'invalid') return invalid(String(result.message ?? 'Invalid XPath input.').slice(0, 1000));
  if (result.status === 'scalar') {
    return encoder.encode(JSON.stringify(result)).length <= maxResultBytes ? result : { status: 'limit' };
  }
  if (result.status === 'nodes') {
    const nodes = [];
    let bytes = 100;
    for (const node of result.nodes.slice(0, maxResults)) {
      bytes += encoder.encode(JSON.stringify(node)).length + 1;
      if (bytes > maxResultBytes) break;
      nodes.push(node);
    }
    return { status: 'nodes', nodes, truncated: Boolean(result.truncated || nodes.length < result.nodes.length) };
  }
  return { status: 'error' };
}
