import { mountTryPane } from "../../src/pane.js";
import type { RunnerAdapter } from "../../src/runner.js";

interface Input { caseName: string; stdin: string }
interface Result {
  exitCode: number;
  stdout: string;
  stderr: string;
  truncated: boolean;
  boundary?: Record<string, boolean>;
  parentBlocked: boolean;
  appStorageSeparated: boolean;
}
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
const encoder = new TextEncoder();
const adapter: RunnerAdapter<Input, Result> = {
  async load() {},
  run(request, { signal, emit }) {
    signal.throwIfAborted();
    if (encoder.encode(request.stdin).length > 4096) throw new Error("Use at most 4 KiB of preset input.");
    return new Promise((resolve, reject) => {
      const frame = document.createElement("iframe");
      frame.title = "Isolated JavaScript runner";
      frame.hidden = true;
      frame.sandbox.add("allow-scripts", "allow-same-origin");
      frame.src = frameUrl.href;
      const channel = new MessageChannel();
      let ended = false, bytes = 0, entries = 0;
      const timer = setTimeout(() => fail("JavaScript runner did not respond."), 15000);
      function stop() {
        if (ended) return;
        ended = true;
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        channel.port1.close();
        frame.remove();
      }
      function fail(message: string) { if (!ended) { stop(); reject(new Error(message)); } }
      function abort() {
        if (!ended) { channel.port1.postMessage({ kind: "cancel" }); stop(); reject(signal.reason); }
      }
      signal.addEventListener("abort", abort, { once: true });
      frame.addEventListener("load", () => {
        if (!ended) frame.contentWindow?.postMessage({ type: "trypane-js-fixed-v1", ...request }, frameUrl.origin, [channel.port2]);
      }, { once: true });
      channel.port1.onmessage = ({ data }) => {
        if (ended) return;
        if (data?.kind === "entered") emit({ kind: "progress", text: "Execution started." });
        else if (data?.kind === "output" && ["stdout", "stderr"].includes(data.stream) && typeof data.text === "string" && data.text.length <= 512) {
          bytes += encoder.encode(data.text).length; entries++;
          if (bytes > 16384 || entries > 100) { fail("Runner output exceeded its bounds."); return; }
          emit({ kind: data.stream === "stdout" ? "progress" : "diagnostic", text: data.text });
        } else if (data?.kind === "error" && typeof data.message === "string" && data.message.length <= 200) fail(data.message);
        else if (data?.kind === "result") {
          const result = data.result;
          if (!result || !Number.isInteger(result.exitCode) || result.exitCode < 0 || result.exitCode > 255 ||
              typeof result.stdout !== "string" || typeof result.stderr !== "string" ||
              encoder.encode(result.stdout + result.stderr).length > 16384 || typeof result.truncated !== "boolean" ||
              data.parentBlocked !== true || data.appStorageSeparated !== true ||
              (result.boundary !== undefined && (!result.boundary || Object.keys(result.boundary).length !== 5 ||
                !["fetchBlocked", "sameOriginFetchBlocked", "nestedWorkerBlocked", "documentUnavailable", "originSeparated"].every(key => result.boundary[key] === true)))) {
            fail("Invalid response or execution boundary failure."); return;
          }
          stop(); resolve({ ...result, parentBlocked: true, appStorageSeparated: true });
        } else fail("Invalid runner message.");
      };
      document.body.append(frame);
    });
  },
};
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
