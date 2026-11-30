# JavaScript library runner

The JavaScript script adapter executes editable, single-file synchronous programs in a pinned QuickJS Wasm VM. It supports data transformations, calculations and text processing; it is not restricted to a built-in operation. The private npm candidate exposes it as sun-trypane/adapters/javascript, with the same request/result contract for programmatic and mounted use. See the [package installation guide](PACKAGE-CANDIDATE.md).

```ts
import { RunController } from 'sun-trypane/core';
import { createJavaScriptScriptAdapter } from 'sun-trypane/adapters/javascript';

const adapter = createJavaScriptScriptAdapter(new URL(configuredRunnerFrameUrl));
const controller = new RunController(adapter, state => {
  if (state.status === 'succeeded') display(state.result);
});
await controller.start(() => ({
  language: 'javascript',
  source: 'const rows = JSON.parse(readAll()); console.log(rows.filter(x => x.active).map(x => x.name).join(", "));',
  stdin: '[{"name":"Amina","active":true},{"name":"Noah","active":false}]',
}));
// On host teardown: controller.dispose();
```

For mounted use, pass a separate adapter instance and the same request shape to mountTryPane. Read the source and preset input from host-owned fields at the start of each run. Inspect ScriptResult.outcome to determine script success; controller succeeded means the adapter returned a result, including guest failures. The [script contract](SCRIPT-EXECUTION.md) defines lifecycle and diagnostics. A configured runner URL must point to a compatible separate origin permitting the application's exact origin; the library does not deploy a service.

## Supported execution model

| Area | Browser QuickJS runner | Local Node.js runner |
| --- | --- | --- |
| Source | One synchronous global script, using syntax supported by the pinned QuickJS engine | One CommonJS file, stored as main.cjs, with Node.js 24 |
| Built-in language features | Calculations, arrays/objects, JSON, string processing and other synchronous engine features | Node's JavaScript engine and built-in modules in the container |
| Input | readLine() consumes one line and strips a trailing CR; null at EOF. readAll() consumes the remaining preset input | Read preset stdin through Node's stream/filesystem APIs; EOF after the supplied input |
| Output | console.log/error; separate stdout/stderr strings and streamed entries | Separate process stdout/stderr through the CLI/editor |
| Module/package APIs | No ES module imports, require, npm package loading or browser module loader | Built-in modules through require; external npm dependencies and ES module sources are outside the current local runner scope |
| Host capabilities | No DOM, fetch, Worker, Node process/filesystem APIs or timers exposed to the guest | Node built-ins available inside a fresh, network-disabled container; no host mounts |
| Async behavior | No event loop or async-job draining; queued Promise jobs fail explicitly | Node event loop, bounded by the container execution deadline; top-level await/ESM input unsupported |
| Isolation and lifecycle | Separate app/runner origins; fresh frame, worker and VM for each run | Fresh nonroot Docker container per run; loopback editor/CLI intended for trusted local snippets |
| Distribution | npm adapter plus separately provisioned static runner assets | [Local CLI/editor and Docker setup](../prototype/javascript/README.md); not a local Node adapter exported by the npm candidate |

Do not treat browser programmatic execution as Node execution: it still uses browser iframe/worker facilities. No automatic Node/browser fallback is performed. Host input and saved state remain outside the guest; globals from one run are not retained by another.

console.log and console.error format strings, numbers, booleans, null and undefined. Objects, functions, symbols and bigints use type placeholders rather than invoking guest getters or recursive formatting. Use JSON.stringify or String explicitly when needed. At most 16 arguments are formatted per call. Writing to stderr does not by itself make a script fail.

## Limits and outcome fidelity

| Resource | Current browser limit | Observation through the public API |
| --- | --- | --- |
| Source | 8 KiB UTF-8 | Oversized source returns invalid-request before starting execution |
| Preset input | 4 KiB UTF-8 | Oversized input returns invalid-request; input is preset, not interactive |
| Output | 16 KiB combined stdout/stderr, 100 messages; each chunk at most 512 UTF-16 code units | Guest truncation returns limit-exceeded and truncated; preserve bounded output |
| Guest execution | 2-second VM interrupt | timed-out when the VM explicitly reports interruption |
| Outer request | 15 seconds for frame loading/execution; frame also has its own startup/invocation deadlines | Adapter deadline returns timed-out; other frame-reported errors may be runner-error because the legacy protocol does not supply a typed reason |
| Memory | 16 MiB guest allocator | Allocation failures are script-error; this is not a total browser or Wasm linear-memory cap |
| Stack | 64 KiB guest VM stack | Stack failure is script-error |

Normal zero-exit completion returns completed. Syntax errors, runtime exceptions, unsupported imports/queued jobs, allocation failures and stack failures currently share script-error/exit 1. Their diagnostic phase remains unknown where the runtime protocol does not positively identify it; the adapter does not infer a structured category from message text. Guest diagnostics identify main.js when available. Unsupported language selection is a separate preflight unsupported outcome. See the [capability descriptor](../src/adapters/javascript-script.ts) for the advertised bounds and limitations.

Programmatic and pane use share runner limits. The pane also caps displayed progress/diagnostic entries; this display truncation does not redefine the script's result. Cancel aborts the active run and retains host fields; late results/output cannot replace a subsequent run. Completion/cancellation/failure must release the hidden frame, worker and message channel. A fresh run starts a fresh guest. Dispose the controller, or unmount the pane, when its owner is removed.

## Package acceptance evidence

The required installed-package proof now exercises an 18-case sequence through both API and pane controls:

- Arithmetic and editable JSON transformations, Unicode preset input/EOF, successful stderr and fresh globals.
- Syntax/runtime diagnostics, absent browser/Node APIs, rejected imports and queued asynchronous jobs.
- Real VM execution deadlines, output bounds, guest allocation/stack failures and UTF-8 source/stdin rejection.
- Recovery after those outcomes, plus active cancellation after output begins, preserved fields and another successful run in each mode.

It compares the results from both entry points, checks complete worker/frame teardown after each run and verifies requests stay on the selected app/runtime origins. The existing source-level fixed/editable proofs and local container/browser suites remain independent regressions. CI retains case names and outcomes in package-consumer-report.json with the exact package/runtime artifacts. Static-only package checks do not establish browser acceptance.

Verified browser coverage is Chromium in CI, including a 390×844 viewport. This does not establish iPhone/Safari timing, cache state, total memory use or broad browser compatibility. No production sandbox audit or new deployment is claimed. General runtime capabilities and origin configuration remain the same as the existing hosted candidate; broader independent release acceptance is tracked separately.
