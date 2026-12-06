// Fixed JavaScript RegExp worker for TryPane's RegexAdapter protocol.
const maxFieldLength = 10_000;
const maxMatches = 100;
const maxMatchBytes = 900_000;
const encoder = new TextEncoder();

function run({ pattern, text, mode }) {
  if (typeof pattern !== 'string' || typeof text !== 'string' ||
      !['first', 'all', 'validate'].includes(mode)) return { status: 'error' };
  if (pattern.length > maxFieldLength || text.length > maxFieldLength) return { status: 'limit' };

  const expression = new RegExp(pattern, 'g');
  if (mode === 'validate') return { status: 'valid' };

  const matches = [];
  let bytes = 0;
  let truncated = false;
  for (const match of text.matchAll(expression)) {
    if (matches.length === maxMatches) {
      truncated = true;
      break;
    }
    const row = {
      text: match[0],
      index: match.index,
      groups: match.slice(1).map(value => value ?? null),
      named: Object.entries(match.groups ?? {}).map(([name, value]) => ({ name, value: value ?? null })),
    };
    // Refuse oversized capture data before serializing repeated substrings.
    const units = row.text.length + row.groups.reduce((sum, value) => sum + (value?.length ?? 0), 0)
      + row.named.reduce((sum, { name, value }) => sum + name.length + (value?.length ?? 0), 0);
    const size = units > maxMatchBytes - bytes ? Infinity : encoder.encode(JSON.stringify(row)).length;
    if (size > maxMatchBytes - bytes) {
      if (!matches.length) return { status: 'limit' };
      truncated = true;
      break;
    }
    bytes += size;
    matches.push(row);
    if (mode === 'first') break;
  }
  if (!matches.length) return { status: 'no-match' };
  const result = { status: 'match', matches, groupNumbers: matches[0].groups.map((_, index) => index + 1) };
  if (truncated) result.truncated = true;
  return result;
}

self.addEventListener('message', ({ data }) => {
  if (!Number.isSafeInteger(data?.id)) return;
  let result;
  try {
    result = run(data);
  } catch (error) {
    result = error instanceof SyntaxError
      ? { status: 'invalid', message: error.message }
      : { status: 'error' };
  }
  self.postMessage({ id: data.id, result });
});
self.postMessage({ status: 'ready' });
