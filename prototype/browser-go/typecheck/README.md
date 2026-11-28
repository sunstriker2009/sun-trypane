# Browser Go type-checking spike

**Decision:** feasible for one file and a limited import set. Keep this as a separate, opt-in candidate rather than replacing the public syntax/formatting checker. The added download is material and phone startup/memory acceptance is still unverified. This directory is tested in CI but is not copied to GitHub Pages.

## Scope and mechanism

The intended host is a TryPane source editor. This spike tests the worker boundary before adding controls. It type-checks one source file with `go/types`; it neither compiles nor executes the submitted program. Direct imports are limited to **fmt, strings, math, strconv**. Other standard-library packages, third-party packages, relative imports and multiple source files are unsupported. This is a Go type check, not a complete `go build` or `go vet` substitute.

`prepare.py` invokes the installed SDK's `go list -export -deps` for `GOOS=js GOARCH=wasm`, with module/network resolution disabled. It keeps only the compiler's `__.PKGDEF` archive member, wrapped in a minimal Go archive, for each dependency. There are no hand-written API stubs. A generated manifest and these archives are embedded in the checker. `go/importer` uses an explicit lookup function to read them from memory. The metadata, checker and `wasm_exec.js` must all come from the same SDK; build them together after an SDK change. Generated exports are ignored by Git.

After the initial static assets load, imports need no requests, filesystem access, Go installation or server compilation. The browser test disables networking **after Wasm instantiation and before checking**; that verifies offline type/import resolution, not first launch without previously downloaded assets.

Source is limited to **8 KiB of UTF-8**, diagnostics to **20**, and each message to **512 Unicode code points**. Locations use physical lines and UTF-8 byte columns, including when the source contains `//line` directives. The harness allows 15 seconds for loading and 10 seconds for a check, and terminates each worker after use. Each warm run creates a fresh worker with cached assets. The termination/recovery check posts work, terminates that worker and successfully starts a new one. There is no hard browser-memory cap, persisted cache or mounted pane in this spike. A future adapter needs source-preserving cancellation, loading failure handling and a host-enforced deadline.

## Reproduce

Use Go 1.26.x, Node 24, Python 3 and the repository's Playwright 1.56.1 test dependency. From the repository root:

```sh
bash prototype/browser-go/build.sh
bash prototype/browser-go/typecheck/build.sh
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install chromium
node prototype/browser-go/typecheck/probe.mjs
```

Set `TRYPANE_CHROME_PATH` to an existing Chromium executable if needed. The probe serves the exact baseline and candidate assets under `/nested/trypane/` on a temporary loopback server. It checks supported imports, type/API mismatches in syntactically valid code, rejected imports, syntax failures, physical positions, bounds, worker termination/recovery and worker-relative assets. Native tests additionally check unknown package members, UTF-8 byte columns, message length, and Wasm integer width. `npm test` remains the shared TypeScript regression check.

CI runs the native build/tests and browser probe within the existing `repository-validation` job, reusing its Go SDK and browser setup. It adds no workflow or manual dispatch. The existing preview artifact includes `dist/browser-go-typecheck/measurements.json`, `exports.json` and `sdk.txt`; these record that run's SDK, browser, sizes and timings. The public staging script still copies only the existing browser Go demos.

## Local evidence · November 28, 2026

Go **1.26.0 linux/amd64** building a **js/wasm** checker; Chromium headless shell **142.0.7444.175**, Linux, 390 × 844 viewport. Native tests and all browser assertions passed. Package metadata totals **1,239,718 bytes across 60 packages**, including transitive dependencies. The table compares Wasm only; both variants also use the matching 17 KB JavaScript runtime plus a small worker.

| Measure | Existing syntax/formatting checker | Type-checking candidate | Added cost |
| --- | ---: | ---: | ---: |
| Wasm bytes, uncompressed | 4,051,845 | 10,231,245 | 6,179,400 |
| Wasm bytes, gzip estimate | 1,132,740 | 3,055,030 | 1,922,290 |
| First click-equivalent load + check | 143 ms | 206 ms | 63 ms |
| Median of five fresh-worker warm checks | 58 ms | 128 ms | 70 ms |
| Warm check range | 52–94 ms | 119–217 ms | — |

These are one local observation set, not a performance guarantee. Timings begin before worker construction and end at the result. Cold means first asset load in a fresh browser context; warm means a fresh worker using HTTP cache. Responses are uncompressed over loopback with no CPU/network throttling. Gzip bytes are calculated locally, not measured Pages transfers. The extra download would matter much more on a slower connection. A mobile viewport does not establish iPhone performance, memory use or Safari compatibility.

## Next exit checks

If the candidate is taken forward, add an explicitly selected type-check mode alongside syntax/formatting, document the import subset in the UI, and reuse TryPane's adapter and cancellation contracts. Measure actual compressed transfer, cold startup and peak memory on an agreed phone/browser before deciding to publish it. Keep editable Go browser execution as a separate milestone. No new hosting or execution service is needed for this compile-free operation.
