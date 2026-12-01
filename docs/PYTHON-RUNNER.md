# Python single-file runner

The private npm candidate exports a **local CPython 3.14.2** script adapter. It runs one edited Python file with preset UTF-8 stdin through an independently provisioned Docker CLI. Both `RunController` and the optional pane can use it. Browser Python currently supports the fixed Regex operation only; this local delivery does not enable editable Pyodide on the public site.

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

Before a browser library runner or editable hosting candidate is delivered, prove a separate credential-free runner origin with exact parent/origin gates, frame and worker CSP, no application storage/cookies, blocked external network/nested workers, a host-owned private completion channel resistant to guest message forgery, independent deadlines/cancel/teardown and clean fresh runs. Verify the Pyodide-to-JavaScript escape probes against the exact staged assets; define the actual Wasm memory maximum and total-memory limitations. Preserve the current Regex path independently. No browser adapter/export, hosted Python editor, additional origin or npm registry publication is introduced by this local delivery. Those remain explicit M44 work.

## Rollback

Remove the local Python export/configuration and stop the loopback server. Restore the previous pinned npm tarball and matching CLI archive/image. Other language adapters and the fixed Python Regex demo remain independent.
