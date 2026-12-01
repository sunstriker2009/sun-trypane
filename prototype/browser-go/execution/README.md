# Go browser compiler feasibility probe

This is a local/CI compiler probe, not an editable browser execution adapter or hosted demo. It cross-builds the actual SDK compiler to Wasm, boots it with matching wasm_exec.js, records the stock filesystem bridge's compilation blocker, then verifies a fresh version run. No submitted program is successfully compiled or executed.

Use Go 1.26.x, Node.js 24, Playwright 1.56.1 and Chromium:

```sh
bash prototype/browser-go/execution/build.sh
node prototype/browser-go/execution/probe.mjs
```

Set TRYPANE_GO_FEASIBILITY_ROOT to an intermediate directory when building and probing. CI uses its temporary directory so the compiler binary is excluded from Pages staging and retained application bundles; only dist/go-browser-feasibility-report.json is retained. The report records SDK/browser, raw compiler bytes, local gzip estimate, observed timings, native compiler diagnostics and recovery. There is a 60-second host deadline per probe and no aggregate browser memory cap.

See the [Go library guide](../../../docs/GO-RUNNER.md) for the supported local path, missing virtual filesystem/linker/stdlib objects and validation scope. Existing type-checking metadata is not a general compiler/runtime distribution.
