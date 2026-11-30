# Embed the JavaScript runner

For npm consumers, start with the [JavaScript library runner](JAVASCRIPT-RUNNER.md). The examples below retain the source-pinned bridge API for compatibility.

New script integrations should use `createJavaScriptScriptAdapter` from `src/adapters/javascript-script.ts` and the [script execution contract](SCRIPT-EXECUTION.md). The preview uses that typed wrapper with explicit language, capabilities and script outcomes. It supports mounted controls and programmatic `RunController` calls.

The original `createJavaScriptAdapter` in `src/adapters/javascript.ts` remains compatible. The examples below document that lower-level API; use the script guide for the new request/result contract.

See the [runtime distribution contract](RUNTIME-DISTRIBUTION.md) for independent provisioning, version compatibility and upgrades.

## Source and deployment

Pin a TryPane source commit, install its committed npm lockfile with Node.js 24, and run `npm ci` then `npm test`. Copy the compiled `dist/src` tree into a versioned directory in the host. Preserve its relative paths. No .NET runtime is needed for this adapter.

The host must supply an absolute URL to a separately hosted, reviewed runner frame. That frame must permit the exact host origin in both its origin check and its `frame-ancestors` header. The adapter rejects the app's own origin, non-HTTP(S) URLs and URL credentials. Use HTTPS outside loopback tests. Never put runner files on the app origin or accept an arbitrary runner URL from query parameters or guest code.

The existing public Sites frame is configured for the TryPane trial's `https://sunstriker2009.github.io` origin. This guide does not provision or approve hosting for another app. Follow the [deployment record](operations/JAVASCRIPT-HOSTED-TRIAL.md) and [runner playbook](operations/RUNNER-PLAYBOOK.md) before connecting another host.

## Mounted controls

Provide a container, a source textarea and a preset-input textarea. The host owns their values and styling. For example, from a module next to a `vendor/trypane/COMMIT/src/` tree:

```js
import { mountTryPane } from "./vendor/trypane/COMMIT/src/pane.js";
import { createJavaScriptAdapter } from "./vendor/trypane/COMMIT/src/adapters/javascript.js";

// Set this in reviewed host configuration, not from user input.
const runnerFrame = new URL(configuredRunnerFrameUrl);
const source = document.querySelector("#source");
const stdin = document.querySelector("#stdin");
const container = document.querySelector("#try-it");

const pane = mountTryPane(container, {
  adapter: createJavaScriptAdapter(runnerFrame),
  showOutput: true,
  readInput: () => ({ source: source.value, stdin: stdin.value }),
  describeResult: result => result.exitCode === 0 ? "Run complete" : "Run failed",
  renderResult(result, element) {
    const output = document.createElement("pre");
    output.textContent = result.stdout;
    const diagnostics = document.createElement("pre");
    diagnostics.textContent = result.stderr;
    const exit = document.createElement("p");
    exit.textContent = "Exit code: " + result.exitCode;
    element.append(output, diagnostics, exit);
  },
});

window.addEventListener("pagehide", () => pane(), { once: true });
```

Render output as text. Preserve the host's fields on cancellation. Call the returned cleanup function when removing the pane. The [demo editor](../prototype/browser-javascript/editable/editor.ts) also provides selectable examples.

## Programmatic calls

```js
import { RunController } from "./vendor/trypane/COMMIT/src/runner.js";
import { createJavaScriptAdapter } from "./vendor/trypane/COMMIT/src/adapters/javascript.js";

const controller = new RunController(
  createJavaScriptAdapter(new URL(configuredRunnerFrameUrl)),
  state => {
    if (state.status === "succeeded") showResult(state.result);
    if (state.status === "failed") showError(state.message);
  },
  output => appendPlainText(output.kind, output.text),
);

await controller.start(() => ({
  source: "console.log('Hello, ' + readLine());",
  stdin: "world",
}));

// Wire these to host actions and lifecycle events:
// controller.cancel();
// controller.dispose();
```

The controller captures input before loading and suppresses stale results. Each execution creates its own hidden frame, worker and private MessagePort. Cancellation or completion removes the frame and closes the host port; frame teardown terminates the worker.

## Contract and limits

`JavaScriptInput` accepts source and preset stdin strings. Source is required in the default editable mode; the optional `caseName` and explicit `"fixed"` mode are retained for the independent proof fixture. New editable hosts should omit the mode argument.

`JavaScriptResult` contains `exitCode`, `stdout`, `stderr`, `truncated`, and verified boundary flags. Editable results also contain `memoryLimitBytes` and `timedOut`. A guest syntax/runtime/limit failure is a completed adapter result with a nonzero exit code; bridge, loading or boundary failures reject the adapter run and produce a failed controller state. Check the exit code rather than interpreting controller `succeeded` as guest success.

Source is limited to 8 KiB UTF-8 and stdin to 4 KiB. Output is bounded to 16 KiB combined and 100 streamed entries. The guest supports synchronous QuickJS scripts with `console.log`, `console.error`, `readLine` and `readAll`. Browser APIs, Node/npm modules and async jobs are unavailable. The guest allocator is limited to 16 MiB and its stack to 64 KiB, with a 2-second VM interrupt and independent outer deadlines. The allocator limit is not a total browser/process-memory limit.

See the [runtime capability and limit details](../prototype/browser-javascript/editable/README.md). This bridge API remains available for source-pinned integration. The private npm candidate exports the typed script wrapper; registry publication remains separate.
