import { RunController } from 'sun-trypane/core';
import type { ScriptRequest, ScriptResult } from 'sun-trypane';
import { mountTryPane } from 'sun-trypane/pane';
import { createJavaScriptScriptAdapter } from 'sun-trypane/adapters/javascript';
import 'sun-trypane/styles.css';

const source = document.querySelector<HTMLTextAreaElement>('#source')!;
const stdin = document.querySelector<HTMLTextAreaElement>('#stdin')!;
const frame = new URL(document.querySelector<HTMLMetaElement>('meta[name="runner-frame"]')!.content);
const readInput = (): ScriptRequest => ({ language: 'javascript', source: source.value, stdin: stdin.value });
const unmount = mountTryPane(document.querySelector<HTMLElement>('#pane')!, {
  adapter: createJavaScriptScriptAdapter(frame), readInput, showOutput: true,
  describeResult: result => result.outcome,
  renderResult(result: ScriptResult, target: HTMLElement) { target.textContent = JSON.stringify(result); },
});
const status = document.querySelector('#api-status')!;
const output = document.querySelector('#api-result')!;
const streamed = document.querySelector('#api-output')!;
const controller = new RunController(createJavaScriptScriptAdapter(frame), state => {
  status.textContent = state.status;
  if (state.status === 'succeeded') output.textContent = JSON.stringify(state.result);
  else if (state.status === 'loading') { output.textContent = ''; streamed.textContent = ''; }
  else if (state.status === 'failed') output.textContent = state.message;
}, entry => { streamed.textContent += entry.text; });
document.querySelector('#programmatic')!.addEventListener('click', () => { void controller.start(readInput); });
document.querySelector('#cancel-api')!.addEventListener('click', () => controller.cancel());
window.addEventListener('pagehide', () => { unmount(); controller.dispose(); }, { once: true });
