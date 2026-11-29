import { mountTryPane } from "../../src/pane.js";
import { createJavaScriptAdapter } from "./bridge.js";

const frameMeta = document.querySelector<HTMLMetaElement>('meta[name="runner-frame"]');
const choice = document.querySelector<HTMLSelectElement>("#probe");
const stdin = document.querySelector<HTMLTextAreaElement>("#stdin");
const target = document.querySelector<HTMLElement>("#try-it");
if (!frameMeta || !choice || !stdin || !target) throw new Error("Missing fixed proof controls.");
const frameUrl = new URL(frameMeta.content);
if (frameUrl.origin === location.origin || !["http:", "https:"].includes(frameUrl.protocol) || frameUrl.username || frameUrl.password) {
  throw new Error("Use a separate credential-free runner origin.");
}
const input = stdin, selected = choice;
const adapter = createJavaScriptAdapter(frameUrl, "fixed");
const unmount = mountTryPane(target, {
  adapter, showOutput: true,
  readInput: () => ({ caseName: selected.value, stdin: input.value }),
  describeResult: result => result.exitCode === 0 || result.exitCode === 7 ? "Probe complete" : "Probe returned an error",
  renderResult(result, element) {
    const summary = document.createElement("p");
    summary.textContent = `Exit code: ${result.exitCode}${result.truncated ? " · Output truncated" : ""}`;
    element.append(summary);
    for (const stream of ["stdout", "stderr"] as const) {
      const pre = document.createElement("pre"); pre.dataset.stream = stream; pre.textContent = result[stream]; element.append(pre);
    }
    if (result.boundary) element.append("Origin, DOM, storage, network and nested-worker checks passed.");
  },
});
window.addEventListener("pagehide", () => unmount(), { once: true });
