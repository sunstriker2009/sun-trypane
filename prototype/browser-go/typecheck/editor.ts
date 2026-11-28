import { mountTryPane } from "../../../src/pane.js";
import { GoTypeCheckAdapter } from "./adapter.js";

const source = document.querySelector<HTMLTextAreaElement>("#source");
const target = document.querySelector<HTMLElement>("#try-it");
if (!source || !target) throw new Error("The Go checker is missing its controls.");
const input = source;
const mount = mountTryPane(target, {
  adapter: new GoTypeCheckAdapter(),
  runLabel: "Check types",
  readInput() {
    if (new TextEncoder().encode(input.value).length > 8192) throw new Error("Use at most 8 KiB of Go source.");
    return input.value;
  },
  describeResult: result => result.diagnostics.length ? "Type errors found" : "Type check passed",
  renderResult(result, container) {
    if (!result.diagnostics.length) { container.append("No type errors found within the supported import set."); return; }
    const list = document.createElement("ul");
    for (const issue of result.diagnostics) {
      const item = document.createElement("li");
      item.textContent = `Line ${issue.line}, byte column ${issue.column} · ${issue.message}`;
      list.append(item);
    }
    container.append(list);
    if (result.truncated) container.append("More errors were omitted.");
  },
});
window.addEventListener("pagehide", () => mount(), { once: true });
// A back/forward-cache restore must recreate the disposed pane.
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
