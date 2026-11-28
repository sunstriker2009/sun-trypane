import { mountTryPane } from "../../../src/pane.js";
import { GoTypeCheckAdapter } from "./adapter.js";
import type { WasmTransfer } from "./adapter.js";
import type { RunContext, RunnerAdapter } from "../../../src/runner.js";
import type { TypeCheckResult } from "./adapter.js";

const source = document.querySelector<HTMLTextAreaElement>("#source");
const target = document.querySelector<HTMLElement>("#try-it");
if (!source || !target) throw new Error("The Go checker is missing its controls.");
const input = source;
const report = document.querySelector<HTMLTextAreaElement>("#report");
const reportStatus = document.querySelector<HTMLElement>("#report-status");
const adapter = new GoTypeCheckAdapter();
type Observation = { run: number; started: number; loadMs?: number; checkMs?: number; totalMs?: number; outcome?: string; wasm?: WasmTransfer };
const active = new Map<number, Observation>();
const observations: Observation[] = [];
let sourceCommit = "unavailable";
let sdk = "unavailable";
function renderReport(): void {
  if (!report) return;
  report.value = JSON.stringify({
    sourceCommit, sdk, browser: navigator.userAgent,
    viewport: { width: innerWidth, height: innerHeight },
    note: "Session observations only. Source and diagnostics are excluded. Cache/network conditions and device memory behavior need to be recorded separately. Null byte counts mean unavailable or cached; timings cover adapter loading/checking and worker creation, excluding input capture and result rendering. Wasm sizes exclude the JavaScript runtime.",
    observations,
  }, null, 2);
}
function finish(context: RunContext, outcome: string): void {
  const item = active.get(context.id);
  if (!item) return;
  active.delete(context.id);
  item.totalMs = Math.round(performance.now() - item.started);
  item.outcome = outcome;
  observations.push({ ...item, started: Math.round(item.started) });
  if (observations.length > 10) observations.shift();
  renderReport();
}
const measuredAdapter: RunnerAdapter<string, TypeCheckResult> = {
  async load(context) {
    const item: Observation = { run: context.id, started: performance.now() };
    active.set(context.id, item);
    try {
      await adapter.load(context);
      item.loadMs = Math.round(performance.now() - item.started);
      if (!context.signal.aborted) item.wasm = { ...adapter.wasmTransfer };
    }
    catch (error) { finish(context, context.signal.aborted ? "cancelled" : "load-failed"); throw error; }
  },
  async run(value, context) {
    const started = performance.now();
    try {
      const result = await adapter.run(value, context);
      const item = active.get(context.id);
      if (item) item.checkMs = Math.round(performance.now() - started);
      finish(context, result.diagnostics.length ? "type-errors" : "passed");
      return result;
    } catch (error) { finish(context, context.signal.aborted ? "cancelled" : "check-failed"); throw error; }
  },
  dispose: () => adapter.dispose(),
};
renderReport();
void Promise.all([
  fetch("SOURCE-COMMIT.txt").then(async response => { if (response.ok) sourceCommit = (await response.text()).trim(); }),
  fetch("dist/browser-go-typecheck/sdk.txt").then(async response => { if (response.ok) sdk = (await response.text()).trim(); }),
]).catch(() => {}).finally(renderReport);
document.querySelector("#copy-report")?.addEventListener("click", () => {
  if (!report || !reportStatus) return;
  void navigator.clipboard?.writeText(report.value).then(() => { reportStatus.textContent = "Report copied."; }).catch(() => {
    report.focus(); report.select(); reportStatus.textContent = "Select and copy the report below.";
  });
  if (!navigator.clipboard) { report.focus(); report.select(); reportStatus.textContent = "Select and copy the report below."; }
});
const mount = mountTryPane(target, {
  adapter: measuredAdapter,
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
