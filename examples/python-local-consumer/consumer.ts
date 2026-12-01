import { RunController } from 'sun-trypane/core';
import type { ScriptRequest, ScriptResult } from 'sun-trypane';
import { mountTryPane } from 'sun-trypane/pane';
import type { ScriptAdapter } from 'sun-trypane';
import 'sun-trypane/styles.css';

const source = document.querySelector<HTMLTextAreaElement>('#source')!;
const stdin = document.querySelector<HTMLTextAreaElement>('#stdin')!;
// The Node adapter stays on the local server. This transport connects the installed pane to it.
function localAdapter(): ScriptAdapter {
  return {
    capabilities: { kind: 'script', language: 'python', runtime: 'local CPython', environment: 'local', singleFile: true, presetStdin: true, api: [], limits: [], limitations: ['Loopback example for trusted snippets only.'] },
    async load() {},
    async run(input, { signal, emit }) {
      const response = await fetch('/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal });
      if (!response.ok || !response.body) throw Error('Local runner unavailable: ' + response.status);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader(); let pending = '';
      try {
        for (;;) {
          const { value, done } = await reader.read(); if (done) throw Error('Runner closed without a result.');
          pending += value;
          for (let newline; (newline = pending.indexOf('\n')) !== -1;) {
            const entry = JSON.parse(pending.slice(0, newline)); pending = pending.slice(newline + 1);
            if (entry.kind === 'result') return entry.result as ScriptResult;
            if (entry.kind === 'output') emit(entry.output);
          }
        }
      } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    },
  };
}
const readInput = (): ScriptRequest => ({ language: 'python', source: source.value, stdin: stdin.value });
const unmount = mountTryPane(document.querySelector<HTMLElement>('#pane')!, {
  adapter: localAdapter(), readInput, showOutput: true,
  describeResult: result => result.outcome,
  renderResult(result: ScriptResult, target: HTMLElement) { target.textContent = JSON.stringify(result); },
});
const status = document.querySelector('#api-status')!;
const output = document.querySelector('#api-result')!;
const streamed = document.querySelector('#api-output')!;
const controller = new RunController(localAdapter(), state => {
  status.textContent = state.status;
  if (state.status === 'succeeded') output.textContent = JSON.stringify(state.result);
  else if (state.status === 'loading') { output.textContent = ''; streamed.textContent = ''; }
  else if (state.status === 'failed') output.textContent = state.message;
}, entry => { streamed.textContent += entry.text; });
document.querySelector('#programmatic')!.addEventListener('click', () => { void controller.start(readInput); });
document.querySelector('#cancel-api')!.addEventListener('click', () => controller.cancel());
window.addEventListener('pagehide', () => { unmount(); controller.dispose(); }, { once: true });
