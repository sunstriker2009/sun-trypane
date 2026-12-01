# Python browser candidate

This is a private evaluation candidate, not a deployed Python service or npm registry release. The interpreter runs in the visitor's browser. The separate runtime origin serves static GET assets only.

The candidate archive contains `host/` (a clean consumer bundled from the installed npm tarball) and `runner/` (the independently provisioned runtime). Keep both trees intact. The runtime archive also ships independently with its inventory/checksum. Use the installed `trypane-runtime-manifest verify /absolute/runner` command before configuring it. Retain the original archives/checksums for rollback; host-side fetches do not automatically verify response hashes.

## Configuration before any deployment

1. Choose a dedicated credential-free HTTPS runtime origin and a separate application origin. Existing origin approvals do not authorize a new deployment.
2. In runner/frame.html, replace `__APP_ORIGIN__` with the exact application origin, without a trailing slash or path. Configure the response's `frame-ancestors` with the same origin.
3. In host/index.html, replace `__RUNNER_FRAME__` with the exact absolute runtime frame.html URL. Keep that URL's worker.mjs, python.wasm, python_stdlib.zip and pyodide-lock.json siblings together under a versioned directory. The adapter rejects URL credentials, query strings and fragments; only loopback HTTP is accepted for local rehearsals.
4. Serve all runtime assets with `Access-Control-Allow-Origin: *` and `X-Content-Type-Options: nosniff`. Serve frame.html and frame.mjs as HTML and JavaScript respectively, worker.mjs as JavaScript, python.wasm as application/wasm, the ZIP as application/zip and lock JSON as application/json. Redirects are not part of the asset contract. Use `Cache-Control: no-store, no-transform` during evaluation to preserve reviewed bytes.
5. The frame response must include this CSP, substituting the exact application origin and the `frameScriptIntegrity` value from VERSIONS.json:

```text
sandbox allow-scripts; default-src 'none'; script-src '__FRAME_SCRIPT_INTEGRITY__' blob: 'wasm-unsafe-eval'; connect-src 'none'; worker-src blob:; frame-ancestors __APP_ORIGIN__; base-uri 'none'; form-action 'none'
```

The host also uses iframe sandbox="allow-scripts", without allow-same-origin. The frame script is a CORS module with a build-generated SRI attribute. Its exact hash is the only external script allowed by CSP; the worker inherits no HTTP script source. `importScripts` is removed before runtime startup as well. This prevents guest code from sending data through script imports as well as connect APIs. It creates a classic blob worker containing the bundled Pyodide ESM loader/runtime; a separate module worker is not required. The blob inherits the opaque origin and frame CSP. No runtime HTTP fetch is needed inside the worker: the host lazily fetches bounded runtime assets with credentials omitted, then transfers them through the private port to the frame and worker. During trusted interpreter initialization only, a private memory-backed fetch shim serves the Wasm and standard library; the original CSP-blocked fetch is restored before any guest executes. Runtime package installation is unavailable.

The application must permit its own adapter's CORS asset fetches to the configured runtime origin and embedding the runtime frame. A platform injecting scripts, changing CSP/CORS, compressing bodies incorrectly or adding redirects requires a new exact-byte HTTPS rehearsal before connection. The archive inventory describes the original template bytes, not the configured served frame. Record configured-body hashes separately. Do not weaken the reviewed CSP to make a platform work.

## Execution boundary and limitations

The frame validates the exact parent window/origin and accepts one private MessagePort. Only the control frame owns that port and the outside execution timer. The guest receives neither. A fresh 256-bit per-run key authenticates native worker output/completion to the control frame; guest calls to postMessage without that key are ignored, with a bounded invalid-message allowance. The initial worker message listener is removed before guest execution.

Pyodide's JavaScript FFI remains available. The classic worker enters strict mode before the bootstrap guard and bundled dependencies, preserving legacy function-introspection restrictions. Before any bundled runtime initialization, the worker build removes Worker/SharedWorker constructors and importScripts throughout its global prototype chain and seals their own globals as undefined. This disables nested worker constructors; CSP also blocks JavaScript eval/Function and external network fetches. Opaque-origin browser rules deny IndexedDB/CacheStorage and access to application DOM/storage/cookies. The control frame can create its one worker; worker-src blob: is therefore intentional. Constructor removal is defense in addition to the opaque origin and CSP, not a claim that deleting a single global creates an interpreter sandbox.

Targeted Chromium probes verify those boundaries, including guest message forgery and attempts to fetch both the application and runtime origins. This is not a general security audit or a public multitenant service guarantee. In particular, guest FFI can mutate its own JavaScript realm, use ephemeral Python files and terminate its worker. The 256 MiB maximum applies only to the patched interpreter Wasm memory. JavaScript, other guest-created Wasm memories, transferred buffers and total browser/process allocations have no enforced aggregate memory limit. These limitations must remain visible when deciding whether a hosting trial is suitable.

The build verifies the existing pinned Pyodide/CPython archive and licenses, then changes only the defined interpreter Wasm memory maximum from 65,536 to 4,096 pages. It rejects a changed memory layout and records the original and derivative Wasm SHA-256 values in VERSIONS.json. It does not mutate the historical Regex runtime. A real 300 MiB Python allocation produces MemoryError in the candidate, followed by a successful fresh run.

Source is at most 8 KiB UTF-8, preset input at most 4 KiB, combined output at most 16 KiB/100 chunks and each diagnostic at most 2,048 UTF-16 units. The control frame allows 45 seconds for startup/compilation and two seconds after execution entry. The host bounds the complete request, including asset download, to 60 seconds. These clocks are independent of the worker. Cancel/dispose/page teardown close the port, remove the frame and terminate its worker; inputs belong to the host and are retained on Cancel. Output retained before a timeout/limit remains bounded. Every run has fresh Python globals, filesystem and worker state.

Execution is synchronous. Top-level await is a compilation error; background Python/JavaScript async work is not awaited and ends with the disposable worker. CPython built-in and bundled pure standard libraries are available, including math, JSON, collections, statistics and datetime. This is Pyodide core, not desktop Python: native packages/OS APIs, sockets/processes and many optional standard-library extensions are unavailable. No external wheels/pip installation or interactive input is provided. Explicit sys.exit codes are normalized modulo 256; zero succeeds and nonzero is a script error, including 124/125. Syntax diagnostics have compilation phase; Python exceptions have execution phase. Diagnostics may include submitted source; the summary report stores case names/outcomes, not user source.

## Rehearsal and rollback

From a pinned repository checkout with Node.js 24:

```sh
npm ci
npm test
bash prototype/browser-python/build.sh
node prototype/browser-python/editable/build.mjs
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install chromium --with-deps
node tools/python-browser-package-smoke.mjs
```

The proof installs the exact private npm tarball offline into a fresh consumer, verifies declarations and package-only imports, creates/checks the runtime manifest, extracts the exact retained archive and serves it at nested paths on separate loopback origins. It exercises programmatic and mounted controls at 390×844, fresh state, real errors, output/memory/deadline bounds, active/loading cancellation, load failure, page teardown and recovery. Its browser version, source commit, case outcomes and scope are retained with the artifacts. A mobile viewport is not phone/Safari or live HTTPS acceptance.

Rollback removes the Python browser host entry/configuration and restores the prior pinned library/runtime pair. The existing local Python adapter and fixed Regex worker remain independent. Do not deploy the editor before exact HTTPS headers/served bodies and the execution matrix pass against the chosen runtime origin.
