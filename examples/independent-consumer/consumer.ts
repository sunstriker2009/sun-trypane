import { RunController } from 'sun-trypane/core';
import type { ScriptAdapter, ScriptRequest, ScriptResult } from 'sun-trypane';
import { mountTryPane } from 'sun-trypane/pane';
import { createJavaScriptScriptAdapter } from 'sun-trypane/adapters/javascript';
import { createCSharpScriptAdapter } from 'sun-trypane/adapters/csharp';
import { createPythonScriptAdapter } from 'sun-trypane/adapters/python';
import 'sun-trypane/styles.css';

type Choice = { id: string; language: string; mode: 'local' | 'browser'; frameUrl?: string; endpoint?: string; source: string; stdin: string };
const source = document.querySelector<HTMLTextAreaElement>('#source')!;
const stdin = document.querySelector<HTMLTextAreaElement>('#stdin')!;
const select = document.querySelector<HTMLSelectElement>('#runner')!;
const status = document.querySelector('#api-status')!;
const output = document.querySelector('#api-result')!;
const streamed = document.querySelector('#api-output')!;
const config: { runners: Choice[] } = await (await fetch('./consumer-config.json')).json();
let controller: RunController<ScriptRequest, ScriptResult> | undefined;
let unmount: (() => void) | undefined;
let choice: Choice;
function factory(item: Choice): ScriptAdapter {
  if (item.mode === 'browser') {
    const frame = new URL(item.frameUrl!);
    if (item.language === 'javascript') return createJavaScriptScriptAdapter(frame);
    if (item.language === 'csharp') return createCSharpScriptAdapter(frame);
    if (item.language === 'python') return createPythonScriptAdapter(frame);
    throw Error('Unsupported browser language.');
  }
  // Only this HTTP transport is bundled. Node-only adapters remain on the trusted server.
  return {
    capabilities: { kind: 'script', language: item.language, runtime: 'configured local CLI', environment: 'local', singleFile: true, presetStdin: true, api: [], limits: [], limitations: ['Loopback consumer for trusted snippets.'] },
    async load() {},
    async run(input, { signal, emit }) {
      const response = await fetch(item.endpoint ?? '/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ runnerId: item.id, request: input }), signal });
      if (!response.ok || !response.body) throw Error('Local runner unavailable: ' + response.status);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader(); let pending = '';
      try { for (;;) {
        const { value, done } = await reader.read(); if (done) throw Error('Runner closed without a result.');
        pending += value;
        for (let newline; (newline = pending.indexOf('\n')) !== -1;) {
          const entry = JSON.parse(pending.slice(0, newline)); pending = pending.slice(newline + 1);
          if (entry.kind === 'result') return entry.result as ScriptResult;
          if (entry.kind === 'output') emit(entry.output);
        }
      } } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    },
  };
}
const readInput = (): ScriptRequest => ({ language: choice.language, source: source.value, stdin: stdin.value });
function choose(id: string) {
  unmount?.(); controller?.dispose();
  choice = config.runners.find(item => item.id === id)!;
  if (!choice) throw Error('Unknown configured runner.');
  source.value = choice.source; stdin.value = choice.stdin;
  unmount = mountTryPane(document.querySelector<HTMLElement>('#pane')!, { adapter: factory(choice), readInput, showOutput: true,
    describeResult: result => result.outcome, renderResult(result, target) { target.textContent = JSON.stringify(result); } });
  controller = new RunController(factory(choice), state => {
    status.textContent = state.status;
    if (state.status === 'succeeded') output.textContent = JSON.stringify(state.result);
    else if (state.status === 'loading') { output.textContent = ''; streamed.textContent = ''; }
    else if (state.status === 'failed') output.textContent = state.message;
  }, entry => { streamed.textContent += entry.text; });
}
for (const item of config.runners) { const option = document.createElement('option'); option.value = item.id; option.textContent = item.id; select.append(option); }
select.addEventListener('change', () => choose(select.value));
document.querySelector('#programmatic')!.addEventListener('click', () => { void controller!.start(readInput); });
document.querySelector('#cancel-api')!.addEventListener('click', () => controller!.cancel());
window.addEventListener('pagehide', () => { unmount?.(); controller?.dispose(); }, { once: true });
choose(select.value);
document.documentElement.dataset.consumerReady = 'true';
