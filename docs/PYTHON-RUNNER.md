# Python single-file runner

The private npm candidate exports a **local CPython 3.14.2** script adapter. It runs one edited Python file with preset UTF-8 stdin through an independently provisioned Docker CLI. Both `RunController` and the optional pane can use it. The candidate also exports an isolated browser adapter, verified through a clean installed-package consumer. The public Python demo still supports the fixed Regex operation only; the editable runtime has not been deployed.

## Provision and run

Use Node.js 24 and Docker on a trusted local workstation. From a pinned repository checkout:

```sh
npm ci
npm test
docker build -t trypane-python-prototype:local-v1 prototype/python
node prototype/python/run.mjs /absolute/path/main.py /absolute/path/input.txt
# Optional loopback editor:
node prototype/python/serve.mjs
```

Open the loopback URL printed by the editor. Its source, input and diagnostics are retained across Cancel; traceback location buttons jump to line starts without inventing UTF-16 columns from Python's visual carets. This server is for trusted local snippets. Do not expose it on a public interface.

The CI `python-local-package-candidate` artifact contains the npm tarball, a separate local runtime archive, checksum and consumer report. Extract the runtime to an absolute trusted directory, verify its external checksum and inventory with the installed `trypane-runtime-manifest verify /absolute/runtime` CLI, then build the image from `/absolute/runtime/python`. The manifest records the actual Python version, Docker image ID, source commit and tested library version. The Dockerfile fixes Python's patch version; Debian base rebuilds can change image bytes. Retain the tested image ID or save the image separately if exact image rollback is required. The archive contains CLI source and notices, not Docker image layers.

Install the private tarball into an independent project with `npm install --ignore-scripts /absolute/path/sun-trypane-0.2.0-dev.0.tgz`. Registry publication is separate. Configure the Node-only adapter:

```js
import { RunController } from 'sun-trypane';
import { createPythonLocalAdapter } from 'sun-trypane/adapters/python-local';

const controller = new RunController(createPythonLocalAdapter({
  runnerPath: '/absolute/runtime/python/run.mjs',
}), state => {
  if (state.status === 'succeeded') console.log(state.result);
});
await controller.start(() => ({
  language: 'python',
  source: 'import json, sys\nprint(sum(json.load(sys.stdin)))',
  stdin: '[10,12,20]',
}));
controller.dispose();
```

Await the active `start()` promise after cancellation before starting another run: it waits for the private CLI completion and Docker removal. An early concurrent attempt returns `runner-error`. Guest-selected exit codes 124/125 remain `script-error`; the private IPC completion channel distinguishes actual runner deadlines/output limits from guest exits. Syntax and runtime errors both use `script-error` with unknown diagnostic phase. The returned stderr retains Python tracebacks and source lines. Source may appear in diagnostics; no source is included in the CI summary report.

## Capabilities and limits

| Area | Local contract |
| --- | --- |
| Source / input | One file; each at most 32 KiB UTF-8. Preset input reaches EOF; no interactive input. |
| APIs | CPython standard library, including JSON, math, collections, statistics and datetime. No pip-installed packages or dependency installation. Python runs with `-I -B -u`; host Python paths/user packages are excluded. |
| Files and network | Fresh nonroot container, read-only root, no host bind mounts, disabled external networking, dropped capabilities and no new privileges. Ephemeral `/work` and `/tmp` each allow 32 MiB. The guest can inspect the container image and use standard-library process/filesystem APIs inside it. |
| Execution | 10 seconds from Docker attach through syntax checking/execution. Docker create/remove each has a separate 8-second command deadline. The adapter adds a 60-second outer CLI watchdog. |
| Output | 64 KiB combined stdout/stderr bytes; the runner stops on overflow. Bounded runner diagnostics can follow. The pane's streamed view is additionally bounded; the final result contains retained output. |
| Memory / processes | Docker cgroup memory and swap ceiling 768 MiB, one CPU, 96 PIDs. This does not bound the host Node/Docker/browser processes. An OOM kill can report `script-error`; it is not falsely labeled a deadline. |
| Lifecycle | Active Cancel terminates the CLI/container; results follow cleanup, and every new run starts a new container. Failed cleanup becomes `runner-error`. |

These container controls reduce accidental resource use for trusted local snippets; they are not a public multitenant service security claim. Do not provide an untrusted CLI path: it executes with the host user's privileges.

## Independent consumer acceptance

`node tools/python-local-package-smoke.mjs` packs the candidate, installs it offline into a fresh project with scripts disabled, checks public declarations and bundles the installed pane/CSS. It creates/verifies a separately copied runtime inventory and archive, then runs varied scripts through the installed Node API and the installed browser pane connected to a loopback-only transport. The fixture uses only public package imports; it does not import repository implementation modules.

The Node matrix covers arithmetic, JSON transformation, Unicode stdin/EOF, standard libraries, stream identity, syntax/runtime errors, guest exit-code collisions, source/input/output bounds, a real deadline and cancellation/recovery. The pane/API browser fixture checks edited source, input, errors, output and deadline bounds, active Cancel retaining fields, and recovery at a 390×844 viewport. CLI tests additionally exercise the memory ceiling, nonroot/read-only/network controls and post-run container cleanup. CI retains the exact package/runtime and `python-local-package-report.json`; this is local execution viewed through Chromium, not Python executing inside Chromium or phone acceptance.

## Editable browser execution boundary review

The [existing Pyodide Regex worker](../prototype/browser-python/README.md) passes data to a fixed function and is not an interpreter sandbox. The pinned Pyodide 314.0.8 distribution provides [Python↔JavaScript access](https://pyodide.org/en/314.0.8/usage/quickstart.html), including the `js` module; the [project documentation](https://pyodide.org/en/314.0.8/) states that Python can access Web APIs. Standard-library and package differences are documented in [Pyodide compatibility](https://pyodide.org/en/314.0.8/usage/wasm-constraints.html).

Inference for editable execution: arbitrary Python in that same-origin worker could reach worker networking, messaging, storage and JavaScript runtime objects. Removing one import name or one global is not a proven isolation boundary. The Regex worker's ready/result channel and same-origin policy must not be reused as an editable-source security claim.

The [isolated browser candidate](PYTHON-BROWSER.md) implements this separate proof. `sun-trypane/adapters/python` exports `createPythonScriptAdapter(frameUrl)` and `pythonBrowserCapabilities`; it is usable with `RunController` or `mountTryPane` from a clean installed tarball. Runtime assets are provisioned independently and loaded lazily with CORS/credentials omitted. The opaque frame validates the exact application origin and owns its private port, per-run worker key and external timer. The worker receives preloaded runtime bytes, keeps guest FFI inside its opaque realm, and runs with network blocked and nested worker constructors removed before runtime startup. Each run gets fresh globals/filesystem/worker state. The historical Regex path is unchanged.

```js
import { createPythonScriptAdapter } from 'sun-trypane/adapters/python';
const adapter = createPythonScriptAdapter(new URL('https://your-isolated-runtime.example/v1/frame.html'));
// Give adapter to RunController or mountTryPane; requests use language: 'python'.
```

The browser path allows 8 KiB source, 4 KiB preset stdin and 16 KiB combined output, measured in UTF-8, with at most 100 output chunks. It syntax-checks before execution, distinguishes compilation/execution diagnostics and supports ordinary exit codes, stdout/stderr and exact preset input/EOF. Startup/compilation, execution and complete-request deadlines are 45/2/60 seconds. A derivative interpreter Wasm maximum of 256 MiB is enforced and tested; **this does not cap JavaScript, other Wasm allocations or total browser/process memory**. Targeted guest-escape and recovery probes are evidence for this candidate, not a general security audit. JavaScript FFI remains available inside the guest worker. Synchronous execution does not await background async work, external packages are unavailable and Pyodide's standard-library/OS capabilities differ from desktop Python.

The [hosting guide](PYTHON-BROWSER.md) specifies exact CSP/CORS/origin gates, the classic bundled blob worker, constructor-removal scope, runtime memory provenance, manifests, setup and rollback. CI retains the exact npm tarball, standalone runtime/checksum, separate host/runner candidate/checksum and installed API/pane report. Local and CI browser evidence remain distinct from hosted HTTPS and phone acceptance. New Python hosting and npm registry publication require separate approval; this candidate does not change deployed origins.

## Rollback

Remove the local Python export/configuration and stop the loopback server. Restore the previous pinned npm tarball and matching CLI archive/image. Other language adapters and the fixed Python Regex demo remain independent.
