# TryPane milestones

**Status** · M0 through M4 are complete. The first release is available as [TryPane 0.1.0](https://github.com/sunstriker2009/sun-trypane/releases/tag/v0.1.0). The owner accepted the manual CodeFolio preview and waived formal iPhone Safari acceptance.

**Tweak. Test. Repeat.** TryPane is an embeddable **Try It** pane for running a built-in operation or editor-supplied code and inspecting the result alongside the input. The host supplies the input and available runners and owns theme, persistence, and execution permissions. TryPane owns the run controls, status, and result display. A runner adapter owns runtime loading, execution, and cancellation.

Build the TryPane component and runner adapter in this repository, using [CodeFolio’s Try It experience](https://github.com/sunstriker2009/sun-codefolio/blob/main/docs/ROADMAP.md) as the starting point. The first real adapter runs CodeFolio’s precompiled C# Regex operation in a browser worker. Reuse the existing Regex implementation where practical so the first integration can check behavior against the current CodeFolio page.

## Delivery sequence

Use the [runner playbook](../operations/RUNNER-PLAYBOOK.md) to plan and verify support for a new language or runtime.

| Milestone | Deliverable | Exit criteria | State |
| --- | --- | --- | --- |
| M0 · Component foundation | Set up a minimal TypeScript browser component, a small host harness, and a fake adapter. Define the host and adapter contracts for run identity, status, cancellation, and structured results. Keep input host-owned and the pane independent of a particular editor. | The host passes its current input when the user selects Run. A fixture demonstrates loading, running, success, failure, and cancellation. Cancel preserves input, stale results cannot replace a newer run, and the core tests run in CI. | Implemented |
| M1 · C# Regex adapter | Build the TryPane adapter around the existing C# Regex worker and embed it in a small reference-style host. Use a host result renderer for highlights and captures. Pin the .NET WebAssembly assets with the preview host and load them on first use. | Valid input matches CodeFolio’s first-match and all-matches behavior, including match ranges and numbered and named captures. Invalid patterns and timeouts surface actionable errors. Repeated successful runs reuse the worker, and a subdirectory deployment loads the runtime assets. | Implemented in PR #8 |
| M2 · Runtime and browser acceptance | Validate the first adapter in Chromium at a mobile viewport. Exercise worker lifecycle, keyboard controls, and failure recovery. | Verify cold start, warm rerun, cancellation, timeout, rerun after cancellation, and teardown with input intact. Verify focus, status announcements, bounded output, mobile layout, and error recovery. Record the browser, deployment path, runtime transfer size, and cold and warm timings for the CI run. | Accepted with iPhone Safari waived |
| M3 · CodeFolio integration preview | Package a versioned pane and runtime bundle. Document embedding, host input and theme, worker asset paths, result rendering, errors, and browser support. Trial the pinned build in a CodeFolio Regex preview with host approval. | A host can embed a pinned build from the guide. The preview preserves current Regex behavior and host-owned inputs and saved test cases. Verify the preview can revert to its previous runner. | Deployed and accepted |
| M4 · First release | Release the embeddable pane and C# Regex adapter under the SUN workflow. | Record the validation evidence, supported browsers, runtime limits, changelog, known limitations, and rollback procedure. Publish the verified bundle from an annotated tag on main. | [Published as v0.1.0](https://github.com/sunstriker2009/sun-trypane/releases/tag/v0.1.0) |
| M5 · Incremental output | Prototype progress and diagnostics for a built-in operation. | Verify bounded output before completion, cancellation and stale output handling, and existing Regex compatibility. | Implemented in the batch demo |
| M6 · Editable C# feasibility | Run a single C# console source file in a local container. | Verify compilation, diagnostics, output limits, cancellation and a fresh rerun. | CLI prototype |
| M7 · Local C# editor | Connect the browser pane to the local container runner over loopback. | Edit a snippet, inspect streamed output and diagnostics, cancel and rerun, and reject requests from other origins. | Local browser prototype |
| M8 · Preset C# standard input | Accept input for console snippets in the local editor and CLI. | Verify input reads, UTF-8, end of file, size limits, and preservation across cancellation. | Implemented |
| M9 · Browser C# compilation | Check a single editable C# source file in a browser worker. | Verify real compiler diagnostics, cancellation, and runtime transfer size on a static origin before considering public execution. | Compile-only Pages preview |
| M10 · Browser execution feasibility | Compile a fixed console snippet and execute the emitted assembly in a browser worker. | Verify preset input and EOF, stdout, stderr, exit code, and exclusion from the public compiler build. | CI probe |
| M11 · Browser execution boundary | Exercise fixed snippets in a browser worker served from a separate origin. | Verify app origin separation, cancellation, an execution deadline, capped output and a fresh rerun. Record memory and deployment requirements. | CI probe |
| M12 · Browser linear memory cap | Limit the probe runtime’s WebAssembly linear memory to 256 MiB. | Inspect the published maximum, trigger an allocation failure with a fixed snippet, and verify a fresh run. | CI probe |
| M13 · Runner host verification | Test the fixed execution worker behind a separate static NGINX origin. | Verify response headers and MIME types, reject writes, and rerun the Chromium isolation, limit and recovery probes. | CI deployment rehearsal |
| M14 · Runner message channel | Connect TryPane controls to the isolated host with a private port per fixed probe. | Verify origin checks, start, cancel, timeout, results and rejection of window messages in Chromium. | CI demo |
| M15 · Fixed execution preview package | Produce separate deployable host and runner bundles from CI. | Test the exact packaged files on distinct origins and document HTTPS deployment and rollback. | Deployment candidate |
| M16 · Private Sites bridge | Open the fixed private C# runner directly and connect to it from the opt-in Pages test. | From a signed-in phone browser, run the console case through Pages, cancel the long-running case, and rerun the console case. | Direct Site and embedded Pages bridge verified by the owner. |
| M17 · Editable browser C# rehearsal | Compile and run one editable console file with preset input in a disposable WebAssembly worker. | In CI, verify changed source, compiler diagnostics, bounded output, deadline, and clean rerun. Review isolation before any hosted editor connects to it. | CI rehearsal |
| M18 · Editable browser C# pane | Connect a source editor and standard input field to TryPane across separate browser origins. | In Chromium, verify Run, diagnostics, output bounds, deadline, cancellation with input preserved, and fresh rerun. | CI rehearsal |
| M19 · Editable C# hosting candidate | Package the editable pane and isolated runner from the exact two-origin CI rehearsal. | Produce a downloadable, commit-identified candidate. Document the credential-free HTTPS setup, phone check, and rollback. | Hosting candidate. Live verification pending. |
| M20 · Local Go runner | Compile and run one Go console file with optional preset input using the shared Docker runner. | Verify compilation, diagnostics, stdout, stderr, exit code, cancellation, and output bounds. | Local CLI prototype |
| M21 · Local Go editor | Connect TryPane to the local Go runner with source and preset input fields. | In Chromium, verify streamed output, compiler location jumps, one active run, cancellation with input preserved, and rerun. | Local browser prototype |
| M22 · Browser Go execution | Run a precompiled Go JSON compactor in a WebAssembly worker on the public demo site. | On the staged site in Chromium, verify valid and invalid JSON, cancellation with input intact, and a fresh rerun. | Fixed Go browser demo |
| M23 · Browser Go syntax checker | Parse and format one editable Go file using the standard library in a browser worker. | Verify valid and invalid syntax, physical line diagnostics, bounded input, and formatted output. Type checking and execution use the local Go runner. | Static browser demo |
| M24 · Browser Go type-checking feasibility | Type-check one file with an explicit standard-library subset and embedded compiler metadata. | Resolve supported imports offline, detect type errors in valid syntax, verify bounds and termination/recovery, and compare download size and cold/warm startup with the syntax checker. | [Feasibility verified](../../prototype/browser-go/typecheck/README.md); bounded checker and phone trial delivered. |
| M25 · Opt-in Go type-checking pane | Connect the bounded type checker to TryPane and package a standalone static preview. | Verify lazy loading, diagnostics, cancellation with source retained, deadlines, failure recovery, stale results and the exact package on a nested path. Document phone acceptance and rollback. | [Packaged pane delivered](../../prototype/browser-go/typecheck/README.md#pane-preview-candidate); owner accepted the phone trial. |
| M26 · Hosted Go phone trial | Stage the verified pane on the existing Pages host as a separate opt-in trial and show a local measurement report. | Verify archive/staging parity, nested loading, timings and available transfer sizes, and source-free reports. Record actual phone/Safari acceptance separately. | [Deployed and owner accepted](../operations/GO-PHONE-ACCEPTANCE.md). Transfer and memory measurements remain unknown. |

## JavaScript runner

| Milestone | Deliverable | Exit criteria | State |
| --- | --- | --- | --- |
| M27 · Local JavaScript runner | Syntax-check and run one CommonJS console file in Node.js 24 Docker using the shared CLI. | Verify UTF-8 preset stdin/EOF, separate streams, syntax/runtime errors, exit status, input/output bounds, cancellation, real deadline, cleanup and rerun. | [Local CLI prototype](../../prototype/javascript/README.md). Require the shared local-runners CI suite before merge. |
| M28 · Local JavaScript editor | Connect the existing TryPane loopback editor to the JavaScript runner. | Verify streamed output, diagnostic jumps after non-ASCII source, exact origin, one active run, cancellation with fields retained and fresh rerun in Chromium. | [Local browser prototype](../../prototype/javascript/README.md). Require the shared local-runners Chromium checks before merge. |
| M29 · JavaScript fixed browser execution | Exercise precompiled fixed JavaScript cases in a disposable worker on a separate runner origin. | Verify private ports, exact parent/origin, frame/worker CSP, cookie and DOM/storage separation, blocked network/nested workers, bounded input/output, deadline, cancellation, cleanup and fresh rerun. | [CI proof](../../prototype/browser-javascript/README.md). Editable rehearsal, memory cap, HTTPS hosting and phone acceptance are separate work. |
| M30 · Editable JavaScript rehearsal | Run one synchronous script in a QuickJS Wasm VM inside the isolated worker. | Verify changed source, explicit console/input capabilities, diagnostics, VM allocation/CPU/stack limits, output bounds, guest message forgery rejection, cancellation and fresh rerun across separate origins. | [Rehearsal](../../prototype/browser-javascript/editable/README.md). VM allocation cap is not a total browser memory cap. |
| M31 · JavaScript hosting candidate | Package separate host/runner trees with pinned runtime and source identity. | Extract and test the exact archive under nested paths; document required headers, HTTPS origins, license files, deployment and rollback. | [Candidate](../../prototype/browser-javascript/editable/README.md). Approved public Sites runner deployed; [live trial verification](../operations/JAVASCRIPT-HOSTED-TRIAL.md) and phone acceptance tracked separately. |
| M32 · JavaScript hosted trial | Serve the editor on Pages and the runtime on a dedicated public Sites origin. | Verify anonymous runtime access, actual CSP/MIME, real HTTPS execution, cancellation, limits and recovery before phone acceptance. | [Hosted trial accepted by the owner](../operations/JAVASCRIPT-HOSTED-TRIAL.md#owner-acceptance); device-specific measurements unrecorded. |
| M33 · Reusable JavaScript adapter | Expose the accepted browser bridge from the shared source API. | Use the public adapter in the demo; preserve fixed-proof imports and exact candidate paths; verify public defaults, input/origin gates, fixed/editable browser suites and shared local-runner regressions. | [Source-pinned integration](../JAVASCRIPT-INTEGRATION.md). |

The local console runner and isolated QuickJS browser rehearsal are complete. The owner accepted the public hosted trial on its separate runtime origin. Device-specific measurements remain unrecorded. Node built-ins are not browser APIs.


## Python runner

| Milestone | Deliverable | Exit criteria | State |
| --- | --- | --- | --- |
| M34 · Python Regex operation | Run CPython re in a browser worker using CodeFolio's pinned Pyodide core. | Verify validation, first/all matches, named/optional groups, empty matches, UTF-16 offsets, bounds, deadlines and worker recovery. | [Built-in operation](../../prototype/browser-python/README.md); general script execution is separate. |
| M35 · Python Regex pane | Connect the shared Regex adapter, register the demo and stage local runtime assets. | Check exact staged paths, lazy loading, mobile layout, cancellation, cleanup and existing runner regressions. | [Python Regex demo](https://sunstriker2009.github.io/sun-trypane/demo/python-regex.html); device-specific acceptance unverified. |


## PCRE2 runner

| Milestone | Deliverable | Exit criteria | State |
| --- | --- | --- | --- |
| M36 · PCRE2 Regex operation | Run the checksum-pinned CodeFolio PCRE2 Wasm backend through the shared Regex protocol. | Verify validation, first/all/empty matching, captures, UTF-16 indices, PCRE2-specific behavior, bounds and engine-limit recovery. | [Built-in operation](../../prototype/browser-pcre2/README.md); native engine semantics preserved. |
| M37 · PCRE2 Regex pane | Register the lazy-loaded demo and stage its local runtime package. | Check nested paths, mobile layout, cancellation, load-failure recovery, worker cleanup and shared regressions. | [PCRE2 demo](https://sunstriker2009.github.io/sun-trypane/demo/pcre2-regex.html); device-specific acceptance unverified. |

## Go phone acceptance and demo listing

The owner accepted the Chrome/iPhone and Safari trial on November 28, 2026. The [acceptance record](../operations/GO-PHONE-ACCEPTANCE.md) distinguishes measured outcomes from unverified download, cache and memory conditions. The checker is listed separately from syntax/formatting, retaining its supported import set and tested URL. Editable Go browser execution remains a separate milestone.

## C# runner closeout

The local C# CLI and editor, public browser compiler, signed-in fixed-runner bridge, and isolated editable browser rehearsal are complete. The [editable hosting candidate](../../prototype/browser-csharp/runner-host/EDITABLE-PREVIEW.md) is available through GitHub Actions. Live editable execution and phone acceptance are deferred pending a separate credential-free HTTPS runner origin. JavaScript is the next active runner.

## M1 verification

[TryPane PR #8](https://github.com/sunstriker2009/sun-trypane/pull/8) builds the .NET 10 WebAssembly bundle and uploads a preview artifact from CI. Its published output was served under `/nested/trypane/` and exercised in Chromium at 390 px. First match, find all, named captures, invalid patterns, no match, the 100-match display limit, a timed-out match and recovery, and runtime asset loading passed. Nine component and adapter tests passed. The C# operation was copied from CodeFolio at the pinned source commit recorded in `runtime/README.md`. See M2 for the later browser evidence and acceptance decision.

## M2 acceptance

The [M2 validation guide](../operations/M2-VALIDATION.md) records Chromium timing and worker lifecycle checks. The owner reported that the manual CodeFolio run looked good and waived formal iPhone Safari acceptance. CI stores `dist/m2-browser-measurements.json` alongside the bundle.

## M3 integration

[TryPane #10](https://github.com/sunstriker2009/sun-trypane/pull/10) added the preview bundle. [CodeFolio #78](https://github.com/sunstriker2009/sun-codefolio/pull/78) embedded it behind `?trypane=1`, and [CodeFolio #79](https://github.com/sunstriker2009/sun-codefolio/pull/79) corrected the source pin and passed the Chromium integration suite. Removing the query parameter restores CodeFolio’s usual runner.

## M4 release

GitHub Releases distributes the compiled pane, C# Regex worker, and runtime as `trypane-regex-0.1.0.tar.gz`. The annotated `v0.1.0` tag points to commit `4ffc24684219a4f5bd36a366f4a78529e4011139`, verified by [main CI](https://github.com/sunstriker2009/sun-trypane/actions/runs/45736156458).

## Validation

- Verify the deployed subdirectory uses pinned, worker-relative assets. Measure transfer size and click-to-result latency for cold and warm runs. Record cache, network, and device conditions when reporting performance measurements.
- End the active worker on cancel or timeout and recreate it on the next run. Check that cancelled or disposed workers cannot publish results, and that closing or unmounting the pane cleans up active work.

## Follow-up exploration

The [runner comparison](RUNNER-COMPARISON.md) compares TryPane with Runno and Pyodide and describes the incremental output prototype. Interactive stdin, multiple files, and general script execution need a concrete host use case.

## M0 foundation

The [local demo](../../README.md#run-the-demo-locally) shows the host passing edited input to the pane, cancelling, rerunning, and recovering from an error. The [runner tests](../../tests/runner.test.mjs) cover input snapshots, cancellation during loading and execution, late results and errors, retry, and teardown.

Follow the [SUN Git workflow](https://github.com/sunstriker2009/sun-ecosystem/blob/main/docs/governance/GIT-WORKFLOW.md).
