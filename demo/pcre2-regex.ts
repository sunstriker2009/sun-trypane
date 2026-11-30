import { mountTryPane } from '../src/pane.js';
import { RegexAdapter } from '../src/adapters/regex.js';
import type { RegexInput } from '../src/adapters/regex.js';

const pattern = document.querySelector<HTMLInputElement>('#pattern');
const text = document.querySelector<HTMLTextAreaElement>('#text');
const mode = document.querySelector<HTMLSelectElement>('#mode');
const target = document.querySelector<HTMLElement>('#try-it');
if (!pattern || !text || !mode || !target) throw new Error('Missing PCRE2 Regex controls.');
const expression = pattern, input = text, operation = mode;
const cleanup = mountTryPane(target, {
  adapter: new RegexAdapter(new URL('../browser-pcre2/regex-worker.mjs', import.meta.url)),
  readInput: () => ({ pattern: expression.value, text: input.value, mode: operation.value as RegexInput['mode'] }),
  describeResult(result) {
    if (result.status === 'valid') return 'Pattern is valid.';
    if (result.status === 'invalid') return result.message;
    if (result.status === 'no-match') return 'No match.';
    if (result.status === 'limit') return 'The PCRE2 engine reached a resource limit. Try a simpler pattern.';
    if (result.status === 'timeout') return 'The match timed out. Try shorter text.';
    if (result.status !== 'match') return 'The PCRE2 Regex runner could not complete the operation.';
    return result.truncated ? 'Showing the first 100 matches.' : `${result.matches.length} ${result.matches.length === 1 ? 'match' : 'matches'}.`;
  },
  renderResult(result, element) {
    if (result.status !== 'match') return;
    const pre = document.createElement('pre');
    pre.textContent = JSON.stringify(result, null, 2);
    element.append(pre);
  },
});
for (const field of [pattern, text, mode]) field.addEventListener('input', () => cleanup.reset());
window.addEventListener('pagehide', () => cleanup(), { once: true });
