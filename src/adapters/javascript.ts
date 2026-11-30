/** Browser adapter for the separately hosted JavaScript runner. Editable mode is the public default. */
import type { RunnerAdapter } from "../runner.js";
export class JavaScriptRunnerError extends Error {
  constructor(readonly code: "timeout" | "output-limit" | "runner", message: string) {
    super(message);
    this.name = "JavaScriptRunnerError";
  }
}
export interface JavaScriptInput { caseName?: string; source?: string; stdin: string }
export interface JavaScriptResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  truncated: boolean;
  memoryLimitBytes?: number;
  timedOut?: boolean;
  boundary?: Record<string, boolean>;
  parentBlocked: boolean;
  appStorageSeparated: boolean;
}

export function createJavaScriptAdapter(frameUrl: URL, mode: "fixed" | "editable" = "editable"): RunnerAdapter<JavaScriptInput, JavaScriptResult> {
  if (frameUrl.origin === location.origin || !["http:", "https:"].includes(frameUrl.protocol) || frameUrl.username || frameUrl.password) throw new Error("Use a separate credential-free runner origin.");
  const encoder = new TextEncoder();
  return {
    async load() {},
    run(request, { signal, emit }) {
      signal.throwIfAborted();
      if (mode === "editable" && (typeof request.source !== "string" || encoder.encode(request.source).length > 8192)) throw new Error("Use at most 8 KiB of source.");
      if (encoder.encode(request.stdin).length > 4096) throw new Error("Use at most 4 KiB of preset input.");
      return new Promise((resolve, reject) => {
        const frame = document.createElement("iframe");
        frame.title = "Isolated JavaScript runner";
        frame.hidden = true;
        frame.sandbox.add("allow-scripts", "allow-same-origin");
        frame.src = frameUrl.href;
        const channel = new MessageChannel();
        let ended = false, bytes = 0, entries = 0;
        const timer = setTimeout(() => fail("JavaScript runner did not respond.", "timeout"), 15000);
        function stop() {
          if (ended) return;
          ended = true;
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          channel.port1.close();
          frame.remove();
        }
        function fail(message: string, code: JavaScriptRunnerError["code"] = "runner") {
          if (!ended) { stop(); reject(new JavaScriptRunnerError(code, message)); }
        }
        function abort() {
          if (!ended) { channel.port1.postMessage({ kind: "cancel" }); stop(); reject(signal.reason); }
        }
        signal.addEventListener("abort", abort, { once: true });
        frame.addEventListener("load", () => {
          if (!ended) frame.contentWindow?.postMessage({ type: (mode === "fixed" ? "trypane-js-fixed-v1" : "trypane-js-editable-v1"), ...request }, frameUrl.origin, [channel.port2]);
        }, { once: true });
        channel.port1.onmessage = ({ data }) => {
          if (ended) return;
          if (data?.kind === "entered") emit({ kind: "progress", text: "Execution started." });
          else if (data?.kind === "output" && ["stdout", "stderr"].includes(data.stream) && typeof data.text === "string" && data.text.length <= 512) {
            bytes += encoder.encode(data.text).length; entries++;
            if (bytes > 16384 || entries > 100) { fail("Runner output exceeded its bounds.", "output-limit"); return; }
            emit({ kind: data.stream === "stdout" ? "progress" : "diagnostic", stream: data.stream, text: data.text });
          } else if (data?.kind === "error" && typeof data.message === "string" && data.message.length <= 200) fail(data.message);
          else if (data?.kind === "result") {
            const result = data.result;
            if (!result || !Number.isInteger(result.exitCode) || result.exitCode < 0 || result.exitCode > 255 ||
                typeof result.stdout !== "string" || typeof result.stderr !== "string" ||
                encoder.encode(result.stdout + result.stderr).length > 16384 || typeof result.truncated !== "boolean" ||
                data.parentBlocked !== true || data.appStorageSeparated !== true ||
                (mode === "editable" && (result.memoryLimitBytes !== 16777216 || typeof result.timedOut !== "boolean")) ||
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
}
