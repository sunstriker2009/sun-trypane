# C# library runners

The private package candidate exposes two C# adapters under the shared single-file script contract. The local adapter requires a provisioned Docker CLI; the browser adapter requires the existing editable WebAssembly hosting candidate. Neither requires a particular editor or application.

| Import | Factory | Environment |
| --- | --- | --- |
| trypane/adapters/csharp-local | createCSharpLocalAdapter({ runnerPath }) | Node.js 24 plus provisioned CLI and Docker image |
| trypane/adapters/csharp | createCSharpScriptAdapter(frameUrl) | Browser plus separate isolated runtime origin |

Use language csharp, source and optional preset stdin. Both factories return ScriptAdapter and can be used with RunController. The browser adapter can also be supplied directly to mountTryPane. For a browser pane backed by local execution, retain the existing loopback editor; the Node-only adapter must not be bundled into browser application code.

## Local execution

Install the npm candidate tarball and obtain the matching csharp-local-package-candidate artifact. Extract its standalone runtime archive into a fresh directory, verify runtime-manifest.json and provision the Docker image using the included csharp/Dockerfile. The manifest records the tested SDK version and image identity; the source Dockerfile's SDK base tag is not an immutable image digest.

```js
import { RunController } from 'trypane';
import { createCSharpLocalAdapter } from 'trypane/adapters/csharp-local';

const adapter = createCSharpLocalAdapter({ runnerPath: '/absolute/runtime/csharp/run.mjs' });
const controller = new RunController(adapter, state => {
  if (state.status === 'succeeded') showResult(state.result);
}, entry => appendOutput(entry.stream, entry.text));
await controller.start(() => ({
  language: 'csharp',
  source: 'Console.WriteLine(Console.ReadLine()?.ToUpperInvariant());',
  stdin: 'hello',
}));
controller.dispose();
```

For a fresh checkout, the [desktop quickstart](https://github.com/sunstriker2009/sun-trypane/tree/main/prototype/csharp/csvhelper)
builds the default and opt-in CsvHelper images and verifies both with the
committed C# examples. The host does not need a .NET SDK.

The configured CLI path is trusted application configuration, never guest input. The local runtime archive preserves run.mjs, the shared container runner and limits, Dockerfile, project/configuration and execution script. It is separate from the npm library and contains no SDK image. Keep the listener local and use trusted snippets; this does not introduce a hosted execution endpoint.

Source/stdin each allow 32 KiB UTF-8. The CLI limits combined guest output to 64 KiB, with a bounded runner diagnostic afterward; the adapter independently caps its capture at 65 KiB. Compilation/execution has the existing 30-second attach budget. Docker operations retain separate 8-second limits. Docker caps container memory at 768 MiB, not host Node memory. Existing CPU/process/read-only filesystem/network restrictions are unchanged.

The adapter forks its configured CLI with a private IPC channel. A completion record is sent only after the CLI's Docker cleanup. Runner-generated deadline/output failures have positive outcomes, independent of guest stdout/stderr. A guest may deliberately return 124 or 125: those values alone do not mean timeout or output overflow. Compiler and program exits remain overlapping, so nonzero compiler/guest results use script-error with raw stderr and diagnostic phase unknown. No phase or resource cause is guessed from text.

Cancel aborts the controller immediately and signals the CLI to stop. The old start promise settles after process completion and temporary-file cleanup. Await that promise before retrying the same adapter: a retry during cleanup returns runner-error rather than starting overlapping work. Missing completion records, startup failures and cleanup failures are runner-error. The configured CLI must honor its cooperative interruption/operation deadlines; the adapter's 60-second watchdog requests interruption, not a guaranteed independent process-kill boundary.

## Browser execution candidate

Configure a separate credential-free HTTPS frame URL implementing trypane-editable-v1. The package API sends source and preset stdin to the frame, while the existing runtime compiles/runs the file inside its disposable worker. It does not deploy or authorize an origin.

The browser candidate accepts 8,192 UTF-16 code units of source and 4,096 input units. Its stdout/stderr writers each cap at 4,096 units. It reports up to 50 compiler diagnostics, and the adapter preserves known compiler severity/locations. Failed compilation returns compilation-error. A positively reported invocation exception returns script-error with execution-phase diagnostic. Captured output returns completed, script-error for a nonzero exit, or limit-exceeded when truncated.

The frame enforces its existing 45-second startup/compilation and 2-second invocation deadlines; the host has a 60-second overall deadline. The host deadline is typed timed-out. Legacy frame error messages have no typed cause and remain runner-error, without parsing their wording. The 256 MiB Wasm linear-memory cap is not a total browser memory cap. Supported references are System.Runtime, System.Console, System.Linq and System.Collections; arbitrary package restore is unavailable. The existing hosted runtime is trimmed: reference availability is not a guarantee that every framework method survives for dynamically compiled snippets. M46 observed that a two-line `int.Parse(Console.ReadLine()!)` sum compiles but returns a generic invocation exception. The hosted runtime hides the inner exception, so the exact cause is unconfirmed. Input-driven conditional arithmetic and the prior text/stream examples execute successfully; the local full SDK path also verifies numeric parsing. This candidate does not claim full framework compatibility.

The browser API is validated against the packaged separate-origin CI rehearsal, alongside the original fixed and editable probes. The existing editor's source-pinned bridge remains compatible. See the [hosting candidate](../prototype/browser-csharp/runner-host/EDITABLE-PREVIEW.md) for NGINX configuration, exact app-origin substitution, MIME/CSP requirements and rollback.

## Delivery state

The package adapters and local runtime artifact are a library implementation step. CI verifies the installed local package with real .NET source/stdin, compiler errors, guest-selected exit-code collision, output bounds, cancellation/cleanup and recovery. The browser rehearsal verifies the shared script API against actual compiled runtime assets. These checks must pass before this implementation is considered verified.

M43 is not closed by CI alone. A separately approved public runtime has been deployed; the shared editor passes HTTPS candidate CI, with post-deployment live verification tracked in the [HTTPS trial record](operations/CSHARP-HOSTED-TRIAL.md). Phone acceptance remains pending. The browser candidate adds runtime-manifest.json, a standalone runtime archive/checksum and retained SDK/NuGet notices. Its frame entry is a template served at /frame through the included NGINX configuration. Origin substitution is a deployment overlay and served-byte/header verification remains required. SDK base image tags and package restore must still be pinned/audited for a public release. The HTTPS trial retains these release constraints. npm registry publication remains pending.
