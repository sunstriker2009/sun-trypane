# Local Python runner

Run one Python 3.14.2 file with preset UTF-8 input in a fresh bounded Docker container. Node.js 24 and Docker are required.

```sh
npm ci
npm run build
docker build -t trypane-python-prototype:local-v1 prototype/python
node prototype/python/run.mjs /absolute/path/main.py /absolute/path/input.txt
node prototype/python/serve.mjs
```

The editor prints its loopback URL. Source/input remain intact after Cancel; errors include traceback line buttons. The CLI syntax-checks the entire file before executing any statement. No third-party packages, external networking or host mounts are provided. This is a local tool for trusted snippets, not a public service.

See the [Python library guide](../../docs/PYTHON-RUNNER.md) for API/pane integration, capability boundaries, exact limits, independently provisioned runtime artifacts, installed-package validation, browser feasibility and rollback.

Validation:

```sh
node --test prototype/python/smoke.mjs
node tools/python-local-package-smoke.mjs
node prototype/python/browser-smoke.mjs
```

The package and editor checks require Playwright 1.56.1 and Chromium, installed by the shared local-runner workflow. Local CLI tests cover real timeout, output/input bounds, memory ceiling, container restrictions, cancellation/cleanup and rerun. The installed consumer proof exercises both the public API and optional pane.
