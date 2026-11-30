import { mountTryPane } from '../../../src/pane.js';
import { createCSharpScriptAdapter } from '../../../src/adapters/csharp.js';
const frame = document.querySelector<HTMLMetaElement>('meta[name="trypane-runner-frame"]')!;
const source = document.querySelector<HTMLTextAreaElement>('#source')!;
const stdin = document.querySelector<HTMLTextAreaElement>('#input')!;
const labels = { completed: 'Run complete', 'compilation-error': 'Compilation failed', 'script-error': 'Script failed',
  'limit-exceeded': 'Output limit reached', 'invalid-request': 'Check input limits', unsupported: 'Unsupported language',
  'runner-error': 'Runner failed', 'timed-out': 'Run timed out' };
const cleanup = mountTryPane(document.querySelector<HTMLElement>('#try-it')!, {
  adapter: createCSharpScriptAdapter(new URL(frame.content)), showOutput: true,
  readInput: () => ({ language: 'csharp', source: source.value, stdin: stdin.value }),
  describeResult: result => labels[result.outcome],
  renderResult(result, target) {
    target.dataset.outcome = result.outcome;
    for (const diagnostic of result.diagnostics) {
      const text = document.createElement('p');
      text.textContent = (diagnostic.location ? `Line ${diagnostic.location.line}: ` : '') + diagnostic.message;
      target.append(text);
    }
    if (result.exitCode !== null) {
      const summary = document.createElement('p'); summary.textContent = `Exit code: ${result.exitCode}${result.truncated ? ' · Output truncated' : ''}`; target.append(summary);
    }
    for (const stream of ['stdout', 'stderr'] as const) {
      if (result.exitCode === null && !result[stream]) continue;
      const output = document.createElement('pre'); output.dataset.stream = stream; output.textContent = result[stream]; target.append(output);
    }
  },
});
window.addEventListener('pagehide', () => cleanup(), { once: true });
