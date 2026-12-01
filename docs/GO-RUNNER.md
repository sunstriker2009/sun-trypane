# Go single-file library runner

The private npm candidate exports the Node-only `sun-trypane/adapters/go-local` adapter for editable Go console programs. It uses the existing independently provisioned Docker CLI, returns the shared script result and works through `RunController` or the optional pane over a trusted loopback transport. Browser Go currently offers fixed operations and checking; editable browser compilation/execution is unsupported. The compiler feasibility probe below records the concrete missing bridge rather than treating the checker as execution.

## Provision and run

Use Node.js 24 and Docker on a trusted local workstation. From a pinned repository checkout:

```sh
npm ci
npm test
docker build -t trypane-go-prototype:local-v1 prototype/go
node prototype/go/run.mjs /absolute/path/main.go /absolute/path/input.txt
# Optional source editor:
node prototype/go/serve.mjs
```

The existing loopback editor supports UTF-8 input, compiler locations, cancellation, retained fields and rerun. Do not expose it as a public execution service.

CI retains a private npm tarball and a separate `trypane-go-local-runtime-candidate.tar.gz` with a manifest, checksum and Go/source notices. Verify the external checksum, extract to a trusted absolute directory, then run the installed `trypane-runtime-manifest verify /absolute/runtime`. Provision Docker by building `/absolute/runtime/go`. The manifest records the source commit, actual Go version, tested package version and image ID. The Dockerfile selects Go 1.26 on Bookworm; the minor tag can receive patch/base updates. Preserve the tested image ID or save it separately for exact image rollback. The runtime archive contains CLI source, not image layers or host-mounted SDK files.

Install the tarball with `npm install --ignore-scripts /absolute/path/sun-trypane-0.2.0-dev.0.tgz`, then use public imports:

```js
import { RunController } from 'sun-trypane';
import { createGoLocalAdapter } from 'sun-trypane/adapters/go-local';

const adapter = createGoLocalAdapter({ runnerPath: '/absolute/runtime/go/run.mjs' });
const controller = new RunController(adapter, state => {
  if (state.status === 'succeeded') console.log(state.result);
});
await controller.start(() => ({
  language: 'go',
  source: 'package main\nimport "fmt"\nfunc main(){fmt.Println(6*7)}',
  stdin: '',
}));
controller.dispose();
```

Await the active `start()` promise after Cancel before starting again: it waits for Docker removal and temporary-file cleanup. An early concurrent call returns `runner-error`. `runnerPath` is trusted executable host configuration, never a guest-selected path.

The [independent consumer](../examples/go-local-consumer) includes a loopback-only Node server that uses this installed adapter, and a browser bundle using the installed pane/API/styles. No repository implementation imports are needed by the consumer. The browser sends requests to the local Node adapter; Go runs inside local Docker, not inside Chromium.

## Capabilities and bounds

| Area | Contract |
| --- | --- |
| Source | One complete `package main` file, at most 32 KiB UTF-8. No multiple-file project or third-party modules. |
| Inputs/APIs | Preset stdin up to 32 KiB UTF-8 followed by EOF; stdout/stderr, ordinary program exit codes and standard-library imports with CGO disabled. No interactive stdin. |
| Compilation/execution | 45 seconds from container attach, including cold standard-library compilation. Docker create/remove have separate eight-second command deadlines. A 90-second outer CLI watchdog reports `runner-error` if the trusted CLI fails to finish; it leaves room for compilation and cleanup. |
| Output | 64 KiB combined guest stdout/stderr; overflow stops the container. Bounded runner diagnostics can follow. The optional pane additionally bounds its streamed view. |
| Memory/processes | 768 MiB Docker memory/swap ceiling, one CPU and 96 PIDs shared by compiler and guest. Host Node/Docker/browser memory is outside this cap. OOM exits may appear as `script-error`, not `timed-out`. |
| Files/network | Nonroot, read-only container root, dropped capabilities, no new privileges, no external network or host bind mounts. Ephemeral `/work` is 192 MiB, `/tmp` 32 MiB and executable `/snippet` 32 MiB. Container standard-library filesystem/process APIs remain available within those controls. |
| Results | Compiler and guest nonzero exits use `script-error` with unknown diagnostic phase, retaining compiler stderr/panic locations. Guest-selected 124/125 do not become deadline/limit outcomes: the CLI uses a private IPC completion sent after Docker cleanup. Actual runner deadlines and output stops remain distinct. |

These controls bound trusted local snippets. They do not turn this CLI/loopback example into a public multitenant execution service. A fresh container starts each run; cancellation, errors and output limits must clean up before another run.

## Acceptance and artifacts

`node tools/go-local-package-smoke.mjs` installs the exact packed tarball offline with scripts disabled into a clean consumer. It checks declarations/public exports, bundles only installed pane/CSS modules, creates and verifies a separate runtime inventory/checksum and tests an exact extracted runtime archive.

The Node API matrix covers edited arithmetic/JSON/standard-library programs, Unicode stdin/EOF, distinct streams/no-newline output, compiler errors and panics, guest exit collisions, source/input/output bounds, real deadline, nonroot/read-only/network controls, container memory failure, active cancellation, cleanup and recovery. The installed browser pane and programmatic controls verify edited scripts, input, compiler/output failures, retained fields and cancellation/recovery at 390×844. CI retains case outcomes, exact engine/image provenance, the npm tarball and runtime/checksum in `go-local-package-candidate`. This is local Go execution viewed through browser controls; it does not establish Go execution inside a browser or phone acceptance.

## Browser feasibility: explicit blocker

The [Go WebAssembly guide](https://go.dev/wiki/WebAssembly) describes building a program with `GOOS=js GOARCH=wasm` and executing the resulting Wasm with a matching `wasm_exec.js`. The shipped bridge does not supply a complete compiler filesystem. The existing type checker keeps only `__.PKGDEF` export metadata, as shown in [its builder](../prototype/browser-go/typecheck/prepare.py); those archives do not contain the full object code needed to link an arbitrary program.

The [M45 probe](../prototype/browser-go/execution) cross-builds the real Go 1.26 `cmd/compile` to Wasm and boots it in a disposable Chromium worker with the SDK's matching JavaScript bridge. It invokes the real compiler's version command, then attempts to compile `main.go` with the stock browser filesystem bridge and records the failing filesystem operation/diagnostic. A fresh compiler worker must still run after the blocked attempt. The probe records raw/gzip-estimate compiler sizes, matching glue size, actual SDK/browser and observed startup/attempt timings under nested loopback paths. A host deadline terminates a stalled worker; there is no total browser-memory cap. Compiler assets remain CI/local intermediates and are not staged on Pages.

**Supported path: the local Go library adapter. Browser execution remains blocked on a virtual compiler filesystem and provisioning a compatible compiler/linker plus full matching standard-library object archives, followed by bounded real guest execution.** No user source is successfully compiled/executed by this probe. Its filesystem failure is evidence of that missing bridge, not a claim that all browser-Go approaches are impossible. The current syntax/type tools retain their existing scope and URLs. No browser execution export or hosted Go compiler service is introduced.

Reproduce the feasibility check with Go 1.26.x, Node.js 24, Playwright 1.56.1 and Chromium:

```sh
bash prototype/browser-go/execution/build.sh
node prototype/browser-go/execution/probe.mjs
```

`dist/go-browser-feasibility-report.json` is retained by repository CI. Gzip is a local size estimate rather than observed network compression; loopback timings are not a mobile/network benchmark. Browser support may be reconsidered with a concrete virtual filesystem/linker proof or another separately evaluated toolchain.

## Rollback

Stop the loopback server and remove the local Go adapter configuration. Restore the previous pinned npm tarball and matching CLI archive/image. Existing Go fixed operations, checkers, other languages and deployed origins remain independent. Registry publication remains separate.
