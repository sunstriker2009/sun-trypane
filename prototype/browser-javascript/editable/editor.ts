import { mountTryPane } from "../../../src/pane.js";
import { createJavaScriptAdapter } from "../bridge.js";

const frame = document.querySelector<HTMLMetaElement>('meta[name="runner-frame"]');
const source = document.querySelector<HTMLTextAreaElement>("#source");
const stdin = document.querySelector<HTMLTextAreaElement>("#stdin");
const target = document.querySelector<HTMLElement>("#try-it");
if (!frame || !source || !stdin || !target) throw new Error("Missing JavaScript editor controls.");
const code = source, input = stdin;
const unmount = mountTryPane(target, {
  adapter: createJavaScriptAdapter(new URL(frame.content), "editable"), showOutput: true,
  readInput: () => ({ source: code.value, stdin: input.value }),
  describeResult: result => result.exitCode === 0 ? "Run complete" : "Run failed. See diagnostics.",
  renderResult(result, element) {
    const summary = document.createElement("p"); summary.textContent = `Exit code: ${result.exitCode}${result.truncated ? " · Output truncated" : ""}`;
    element.append(summary);
    for (const stream of ["stdout", "stderr"] as const) {
      const pre = document.createElement("pre"); pre.dataset.stream = stream; pre.textContent = result[stream]; element.append(pre);
    }
  },
});
window.addEventListener("pagehide", () => unmount(), { once: true });
