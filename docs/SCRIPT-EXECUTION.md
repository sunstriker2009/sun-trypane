# Script execution contract

TryPane provides a source-level TypeScript contract for bounded, single-file scripts. The first implementation is `createJavaScriptScriptAdapter` in `src/adapters/javascript-script.ts`. Public types are in `src/script.ts`. The [runtime distribution contract](RUNTIME-DISTRIBUTION.md) defines independent provisioning; the [package candidate](PACKAGE-CANDIDATE.md) supplies public npm exports and provisioning manifest tooling. The examples below retain the compiled repository paths for source-pinned consumers.

## Requests and capabilities

`ScriptRequest` contains a language identifier, one complete source string and optional preset stdin (default: empty). Select an adapter explicitly; there is no automatic language routing or implicit fallback. The JavaScript identifier is `javascript`. Runtime origins are adapter configuration, never script input. Build a fresh request from editor values for each run; do not mutate a request after submission. `RunController` invokes the input callback synchronously before loading and does not deep-clone arbitrary inputs.

Every `ScriptAdapter` exposes readonly `capabilities`: operation kind, language/runtime, environment, single-file and stdin support, available APIs, scoped limits and limitations. Capabilities describe the installed adapter; they do not configure or increase its limits. A compile-only tool or fixed operation is not a script executor. Existing specialized adapters retain their existing contracts and are not implicitly registered as `ScriptAdapter` instances.

The JavaScript adapter requires a browser, even without a mounted pane. It creates an iframe and message channel to a compatible runner on a separate origin. Importing the types or adapter module does not require a DOM; constructing/running the browser adapter does. It does not provide Node.js execution.

## Programmatic use

```js
import { RunController } from './dist/src/runner.js';
import { createJavaScriptScriptAdapter } from './dist/src/adapters/javascript-script.js';

const adapter = createJavaScriptScriptAdapter(new URL(configuredRunnerFrameUrl));
const controller = new RunController(adapter, state => {
  if (state.status === 'succeeded') {
    const result = state.result;
    showOutcome(result.outcome, result.stdout, result.stderr, result.diagnostics);
  }
  if (state.status === 'failed') showInfrastructureError(state.message);
}, entry => appendOutput(entry.stream ?? entry.kind, entry.text));

await controller.start(() => ({
  language: 'javascript',
  source: 'console.log(JSON.parse(readAll()).reduce((a,b)=>a+b,0));',
  stdin: '[10,12,20]',
}));
// On host actions/lifecycle: controller.cancel(); controller.dispose();
```

For controls, give the same adapter and request callback to `mountTryPane`. Supply a result renderer and describe the script outcome in `describeResult`; the generic pane does not interpret language outcomes. The JavaScript preview demonstrates this integration.

## Completion and diagnostics

`RunState.status` describes the controller lifecycle. Its historical `succeeded` state means the adapter returned a result; inspect `ScriptResult.outcome` to determine whether the script succeeded. This preserves compatibility with existing specialized adapters.

| Outcome | Meaning |
| --- | --- |
| `completed` | Script returned normally with zero exit code. |
| `script-error` | Guest reported an error or nonzero exit; exact phase may be unknown. |
| `compilation-error` | An adapter positively identified a compilation failure. |
| `timed-out` | VM execution or adapter request deadline expired. |
| `limit-exceeded` | An adapter positively identified an exceeded resource bound. |
| `invalid-request` | Input failed validation before execution. |
| `unsupported` | Requested language/capability is not supported by this adapter. |
| `runner-error` | Runner loading, transport, protocol or other infrastructure failure. |

Results contain separate stdout/stderr, an exit code or `null` when unavailable, an output-truncation flag and diagnostic records. A diagnostic has severity, phase and message, with optional one-based UTF-16 line/column. Do not invent positions or classify failures by parsing message text. stderr alone does not mean failure: a successful script can write to stderr.

The current JavaScript protocol does not distinguish syntax, runtime, allocation or stack failures: these remain `script-error`, with phase `unknown` and the original stderr. Output truncation and VM timeout have explicit protocol flags. Infrastructure timeout/output overflow use typed adapter errors. Other unexpected bridge errors become `runner-error`. Partial output received before a bridge failure remains available through output events; the terminal failure result does not reconstruct those streams. Cancellation does not fabricate a script result or exit code.

## Lifecycle and streaming

- One active run per controller. Calls to `start` while busy or after disposal are ignored, without reading input. Separate controllers require separate adapter instances; adapter sharing is not a supported concurrency contract.
- Input is captured before loading. Lifecycle is loading → running → succeeded/failed, or cancelled while busy. Script failures returned as results follow the succeeded lifecycle with their explicit outcome.
- Cancel immediately publishes `cancelled`, aborts the current signal and permits another run. Adapters must release their active resources on abort. Late results, errors and emitted output from the old run are ignored. The old start promise may settle later; UI state does not wait for it.
- Dispose aborts without publishing a cancellation state, releases adapter resources when provided and prevents future runs. Hosts should dispose once when tearing down the controller. Pane unmount handles this for mounted controls.
- Output events preserve adapter arrival order. `kind` remains progress/diagnostic for compatibility; optional `stream` distinguishes stdout/stderr. stdout uses progress and stderr uses diagnostic, without treating every stderr chunk as a structured error.
- Runner transport bounds apply to programmatic and mounted use. The pane additionally displays at most 100 entries of 512 UTF-16 code units; that display truncation does not change the script's terminal result. Output clears on a new run/reset; cancellation retains displayed output and host inputs.

## JavaScript limits and compatibility

The wrapper uses the existing editable QuickJS bridge and the same isolated runner. The published runtime protocol, frame/worker isolation and existing Regex APIs are unchanged. The old `createJavaScriptAdapter` remains available. `JavaScriptRunnerError` extends Error; existing message-based consumers remain compatible.

Limits are 8 KiB UTF-8 source, 4 KiB UTF-8 stdin, 16 KiB combined output and 100 stream messages, a 2-second guest execution budget, a 15-second outer frame/request deadline, a 16 MiB guest allocation limit and a 64 KiB VM stack limit. Guest allocation limits do not bound total browser or Wasm linear memory. No runtime downloads occur for unselected languages through this adapter. The configured runner must implement the matching protocol and limits; the library does not install or deploy that server.

The guest exposes synchronous ECMAScript, console.log/error and preset-input readLine/readAll. Browser APIs, Node built-ins, filesystem/network access, package imports and asynchronous execution are unavailable. No new C#, Python or Go execution support is implied by these shared types. Runtime distribution, npm packaging and per-language productization remain separate milestones.
