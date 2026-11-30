# JavaScript local runner

The first JavaScript runner follows the [runner playbook](../../docs/operations/RUNNER-PLAYBOOK.md): prove editable execution locally, then connect the existing TryPane pane. The host is the local console editor or a script calling the CLI. The independent [browser QuickJS library runner](../../docs/JAVASCRIPT-RUNNER.md) has a different capability model and distribution path.

## Scope and setup

Use Node.js 24 and Docker. The container runs **one CommonJS file** using Node.js 24 and built-in modules. Source is stored as `main.cjs` regardless of the input filename. ES module imports, top-level await, npm dependencies, multiple files and interactive stdin are outside this first runner. Use `require('node:fs').readFileSync(0, 'utf8')` for optional preset stdin; the stream ends at EOF.

```sh
npm ci
npm run build
docker build -t trypane-javascript-prototype:local-v1 prototype/javascript
node prototype/javascript/serve.mjs
```

Open <http://127.0.0.1:8030/>. Edit the sum example, select Run, inspect output/diagnostics, then Cancel and rerun. Source and stdin stay in the host's fields. Only one run may be active per local listener. Exact loopback Host and request Origin are required; the listener binds to `127.0.0.1`.

For the CLI, save this as `example.js`:

```js
const fs = require('node:fs');
const input = fs.readFileSync(0, 'utf8');
console.log('Hello, ' + input.trim() + '!');
console.error('Done');
```

```sh
node prototype/javascript/run.mjs example.js
node prototype/javascript/run.mjs example.js input.txt
```

The CLI forwards stdout/stderr separately and returns the program's exit status. A syntax check runs before execution, so a parse error cannot execute earlier statements. Syntax failures return 65; runtime exceptions normally return 1; cancellation returns 130; the deadline returns 124; input/output/setup failures return 125. Program-selected exit codes can overlap these values; use diagnostics to distinguish them.

## Limits and execution boundary

| Resource | Limit and behavior |
| --- | --- |
| Source and preset stdin | Each up to 32 KiB of UTF-8, matching the shared runner. CLI inputs must be regular files. |
| Output | Up to 64 KiB combined stdout/stderr from the container, followed by a runner diagnostic if exceeded. The pane additionally uses its existing bounded text display. |
| Runtime | 10 seconds, including Node syntax checking and execution, beginning when the shared CLI starts Docker attach. Docker setup/cleanup calls retain their separate 8-second timeout. Cancel, deadline and output-limit stops force-remove the container before CLI exit. |
| Memory | Shared container cap: 768 MiB including Node and child processes. V8 old-generation heap: 128 MiB; this flag does not cap buffers or total process memory. |
| CPU/processes | One CPU and at most 96 processes under the shared container policy. |
| Files and network | Fresh nonroot container (UID 65532), read-only root, no host mounts, network disabled, dropped capabilities and no new privileges. Writable `/work` and `/tmp` tmpfs mounts are each 32 MiB and noexec. |

This is for trusted local snippets under the same model as the C# and Go local runners. Node built-ins provide filesystem/process APIs within the container; this is not a hosted multi-user execution service. A fresh container is created per run. The shared CLI and loopback server are reused without changing their limits or protocol.

Runtime stack columns use Node's UTF-16 positions, matching textarea offsets. The editor ignores paths outside `/work/main.cjs` and skips invalid positions. A syntax header without a column jumps to the line start rather than guessing from caret spacing. A precise stack location replaces the header for that line. Editing source invalidates old jump controls.

## Validation

```sh
npm test
node --test prototype/javascript/smoke.mjs
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install chromium
node prototype/javascript/browser-smoke.mjs
```

CLI checks exercise UTF-8 input/EOF, separate streams, explicit exit status, syntax/runtime locations, cancellation, the real 10-second deadline, rerun/container cleanup, input/output limits, nonroot execution, read-only root and disabled external networking. Chromium checks streamed output, a diagnostic jump after non-ASCII source, exact-origin rejection, input limits, one active run, cancellation with fields retained, fresh rerun and mobile layout. Shared `npm test` checks the controller and three-language CI selection.

The existing `local-runners` workflow adds JavaScript to its shared setup. JavaScript-only changes run its image/CLI/browser checks; shared or unknown changes select C#, Go and JavaScript. Dispatch supports `all`, `csharp`, `go` or `javascript`. This runner/selector PR must pass **both repository-validation and local-runners**, with all three local languages selected. No extra workflow or Pages runtime is added.

The development environment has no Docker executable; local TypeScript/core checks are available, while actual container and editor validation runs in GitHub CI. CI evidence is recorded in the milestone/PR. This local runner does not establish phone or hosted-browser acceptance. The separate [QuickJS browser runner](../../docs/JAVASCRIPT-RUNNER.md) has its own package proof, limits and deployment record; its acceptance does not change the trusted-local-snippet scope of this Docker runner.
