import { createPCRE2, FLAGS, PCRE2CompileError, PCRE2MatchError } from './_pcre2/10.49.3/lib/index.js';

const encoder = new TextEncoder();
const limitErrors = new Set([-47, -53, -63]);

export async function createRegexOperation() {
  const engine = await createPCRE2();
  return ({ pattern, text, mode } = {}) => {
    if (typeof pattern !== 'string' || typeof text !== 'string' || !['first', 'all', 'validate'].includes(mode) ||
        pattern.length > 10000 || text.length > 10000 || encoder.encode(pattern).length > 32768 || encoder.encode(text).length > 32768) {
      return { status: 'invalid', message: 'Use a supported operation and at most 10,000 characters / 32 KiB UTF-8 per field.' };
    }
    let regex;
    try {
      // Preserve CodeFolio's UTF-only semantics; Unicode properties are explicit in the pattern.
      regex = engine.compile(pattern, FLAGS.UTF);
      const { captureCount } = regex.patternInfo();
      if (captureCount > 128) return { status: 'invalid', message: 'Use at most 128 capture groups.' };
      if (mode === 'validate') return { status: 'valid' };
      const matches = [];
      let bytes = 0, truncated = false;
      for (const value of regex.matchAllIterator(text, { matchLimit: 100000, depthLimit: 1000 })) {
        if (matches.length === 100) { truncated = true; break; }
        const match = { text: value.match, index: value.index, groups: value.groups,
          named: Object.entries(value.namedGroups ?? {}).map(([name, value]) => ({ name, value })) };
        bytes += encoder.encode(JSON.stringify(match)).length;
        if (bytes > 900000) return { status: 'invalid', message: 'The result exceeds its size limit; narrow the pattern or input.' };
        matches.push(match);
        if (mode === 'first') break;
      }
      return matches.length ? { status: 'match', matches, groupNumbers: Array.from({ length: captureCount }, (_, i) => i + 1), truncated }
        : { status: 'no-match' };
    } catch (error) {
      if (error instanceof PCRE2CompileError) return { status: 'invalid', message: error.message.slice(0, 500) };
      if (error instanceof PCRE2MatchError && limitErrors.has(error.code)) return { status: 'limit' };
      return { status: 'error' };
    } finally { regex?.destroy(); }
  };
}
