import { createJavaScriptAdapter, JavaScriptRunnerError } from "./javascript.js";
import type { RunnerCapabilities, ScriptAdapter, ScriptResult } from "../script.js";

/** No browser access at import time. Construction/execution require a browser. */
export const javaScriptCapabilities: RunnerCapabilities = Object.freeze({
  kind: "script", language: "javascript", runtime: "QuickJS 0.32.0", environment: "browser",
  singleFile: true, presetStdin: true,
  api: Object.freeze(["synchronous ECMAScript", "console.log", "console.error", "readLine", "readAll"]),
  limits: Object.freeze([
    { resource: "source", value: 8192, unit: "utf8-bytes", scope: "submitted source" },
    { resource: "stdin", value: 4096, unit: "utf8-bytes", scope: "preset input" },
    { resource: "output", value: 16384, unit: "utf8-bytes", scope: "combined stdout/stderr; also capped at 100 messages" },
    { resource: "execution", value: 2000, unit: "milliseconds", scope: "guest VM execution" },
    { resource: "request", value: 15000, unit: "milliseconds", scope: "frame loading and execution together" },
    { resource: "memory", value: 16777216, unit: "bytes", scope: "guest allocator only" },
    { resource: "stack", value: 65536, unit: "bytes", scope: "guest VM stack" },
  ].map(limit => Object.freeze(limit)) as RunnerCapabilities["limits"]),
  limitations: Object.freeze([
    "No DOM, network, filesystem, Node built-ins, package imports or asynchronous event loop.",
    "Memory limits do not cap total browser memory or Wasm linear memory.",
    "Syntax, runtime, allocation and stack errors share exit code 1; their phase is unknown.",
    "Requires a compatible separately hosted runner; does not deploy runtime assets.",
  ]),
});

function failure(outcome: ScriptResult["outcome"], message: string): ScriptResult {
  return { outcome, stdout: "", stderr: "", exitCode: null, truncated: false,
    diagnostics: [{ severity: "error", phase: "unknown", message }] };
}

export function createJavaScriptScriptAdapter(frameUrl: URL): ScriptAdapter {
  const adapter = createJavaScriptAdapter(frameUrl, "editable");
  const encoder = new TextEncoder();
  return {
    capabilities: javaScriptCapabilities,
    load: context => adapter.load(context),
    async run(request, context) {
      context.signal.throwIfAborted();
      if (!request || request.language !== "javascript") return failure("unsupported", "This runner supports javascript only.");
      if (typeof request.source !== "string" || encoder.encode(request.source).length > 8192)
        return failure("invalid-request", "Use at most 8 KiB of source.");
      if (request.stdin !== undefined && (typeof request.stdin !== "string" || encoder.encode(request.stdin).length > 4096))
        return failure("invalid-request", "Use at most 4 KiB of preset input.");
      try {
        const result = await adapter.run({ source: request.source, stdin: request.stdin ?? "" }, context);
        return {
          outcome: result.timedOut ? "timed-out" : result.truncated ? "limit-exceeded" : result.exitCode === 0 ? "completed" : "script-error",
          exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr, truncated: result.truncated,
          diagnostics: result.exitCode !== 0 && result.stderr
            ? [{ severity: "error", phase: "unknown", message: result.stderr }] : [],
        };
      } catch (error) {
        context.signal.throwIfAborted();
        if (error instanceof JavaScriptRunnerError)
          return failure(error.code === "timeout" ? "timed-out" : error.code === "output-limit" ? "limit-exceeded" : "runner-error", error.message);
        return failure("runner-error", "JavaScript runner failed. Try again.");
      }
    },
  };
}
