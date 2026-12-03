# Runtime validation and workflow maintenance

TryPane supports several distinct runtime paths. Their builds are intentional coverage:

| Path | Validation |
| --- | --- |
| Public browser Regex, compilation-only C# and Go demos | Required `repository-validation` job builds and tests the staged site, then main can publish Pages. |
| Browser Go type-checking spike | The same job builds/tests the separate candidate and runs its offline/import, bounds and recovery probe with the existing browser setup. Reports stay in the preview artifact. Pages staging includes only the separate opt-in trial under `previews/go-types/`; the standard demos do not load it. |
| Opt-in Go type-checking pane | The same job packages the static preview, verifies every staged trial file against the exact archive, and checks its UI and local measurement report on a nested path. Adapter lifecycle tests run in `npm test`; the archive and validation report are included in the existing preview artifact. |
| Fixed browser C# execution and editable hosting candidate | `browser-csharp.yml` builds the distinct execution-probe/editable feature modes and verifies their hosting behavior. |
| Fixed browser JavaScript execution | The existing required job stages the separate proof and runs its two-origin Chromium suite, retaining the staged files and report in the preview artifact. No Pages route or additional workflow is created. |
| Editable browser JavaScript rehearsal | The same required job builds the pinned QuickJS worker, packages separate host/runner trees and extracts/tests that exact archive. Guest limit/capability tests run in the core suite, with a 30-second process watchdog around npm test. Dependencies also trigger all three local Docker runners. No JavaScript execution route is added to Pages. |
| Local Docker C#, Go and JavaScript runners | `local-runners.yml` builds the selected image(s), runs the unchanged CLI smoke suites and checks the browser editors. |

The browser and Docker compiler paths are supported use cases with different execution/isolation models. Neither is retired by the local workflow consolidation.

## Shared local-runner validation

`local-runners.yml` replaces `csharp-prototype.yml` and `go-prototype.yml`. For a PR that affects shared inputs, both languages share one runner, Node/npm setup, TypeScript build and Chromium setup. Each language retains its image tag, Docker build command, CLI assertions and browser-editor smoke script. Each browser script closes its browser/server before the next runs.

A change only under `prototype/csharp/`, `prototype/go/` or `prototype/javascript/` selects that language. Shared or unfamiliar inputs select all three; missing revisions, failed/empty diffs and unexpected unmatched changes also run all three. Git rename detection is disabled so old and new paths both influence scope. Dependencies and the selection helper/tests are included in the workflow's triggers. Known Markdown documentation accompanying a language change does not activate the other language.

PR-only automatic validation is retained; no new main/push run is added. Manual dispatch offers `all`, `csharp`, `go` or `javascript` in the `language` field. Use this form instead of the retired workflow filenames. Shared changes use sequential tests and a 15-minute job timeout instead of two independent eight-minute jobs. Passing runs execute all selected CLI and browser assertions; a failure stops later work.

## Required checks and validation

The live ruleset requires `repository-validation`, which is unchanged. The old standalone `smoke` checks were not required. Before merging the consolidation, require both the existing main CI check and `local-runners` to succeed, including both languages on this CI-edit PR; do not auto-merge on the main check alone.

Nine selection regression tests cover language-only/mixed inputs, shared or unknown files, manual selection, unavailable diffs and cross-language renames. A real temporary Git repository verifies deletion and filenames with spaces. The core `npm test` command discovers these tests too. No production runtime, sandbox limits, compiler mode, package version, Pages workflow or repository setting is changed.

For changes shared by both local languages, this removes one runner and one duplicate editor/dependency/browser setup. Language-only changes still build/test that language. Savings depend on runner rounding and execution duration; longer sequential wall time is an expected tradeoff. Do not launch extra manual runs just to measure savings.

To roll back, revert the consolidation PR so both old workflow files return together. Existing runtime/browser test scripts remain available at their original paths.

## JavaScript runner coverage

The Node.js 24 CommonJS CLI/editor joins the existing local workflow, with one image build, CLI smoke suite and Chromium editor check. The original C# and Go commands and shared execution/server code are unchanged. JavaScript-only inputs select only JavaScript; mixed language inputs select their union; shared/unknown inputs and diff failures select all three. The current selector/workflow change must pass all three languages before merge, even though the live required check name remains repository-validation.

JavaScript checks include UTF-8 stdin and EOF, syntax/runtime diagnostics and UTF-16 location jumps, program exit codes, input/output bounds, cancellation, a real execution timeout, cleanup and fresh rerun. No new workflow or automatic main/push Docker run is added. Node execution stays local; the Pages example links to setup instructions. Browser-hosted editable execution remains a separate isolation/deployment milestone.

Python Regex uses the checksum-pinned Pyodide core and the shared Regex adapter. Main CI builds it, tests its real worker and pane at a nested path, and stages the demo with local runtime assets. `dist/python-regex-report.json` records browser evidence separately from phone acceptance.

PCRE2 Regex uses the checksum-pinned package with embedded Wasm. Main CI verifies the real packaged operation, then tests the staged pane at nested paths and retains `dist/pcre2-regex-report.json`. Engine `limit` results are distinct from host timeouts. Device-specific acceptance remains separate.

## Python local execution candidate

The shared local-runner workflow supports Python alongside C#, Go and JavaScript. Python changes select its CLI/container, loopback editor and clean installed-package API/pane checks; shared adapter or package changes run all four language suites. Python uses the version-pinned CPython image and verifies its runtime version. CI retains `python-local-package-candidate` with the exact npm tarball, independent CLI runtime/manifest/checksum and consumer report. Chromium checks a loopback pane; this does not establish editable browser Python support.

## Isolated browser Python candidate

The CI `python-browser-candidate` job builds the pinned Pyodide core with a scoped Wasm memory derivative, then runs `tools/python-browser-package-smoke.mjs` against the installed npm API/pane and an exact extracted runtime archive. It verifies editable scripts, diagnostics/input/streams/limits, opaque storage, private completion/forgery handling, disabled nested worker constructors, CSP network blocking, active/loading cancellation, teardown and recovery. Repository validation depends on this job and fails explicitly if it fails or is skipped. The retained artifact contains the exact npm package, separate runtime and host/runner candidates, checksums and report. No Python Pages editor or runtime deployment is added by this job.

## General Go library acceptance

The shared local-runner job now validates the exact installed Go adapter through Node API and pane controls, including varied programs, UTF-8/EOF, errors, real deadline/output/memory bounds, container restrictions, cancellation and cleanup. It retains the npm tarball, separate verified runtime/checksum, Go notice and engine/image provenance in `go-local-package-candidate` for seven days. All four languages run for shared adapter/package changes. Repository validation cross-builds the real Go compiler into its temporary directory and runs the Chromium stock-filesystem feasibility probe. Its report is retained, while compiler assets are excluded from Pages staging. This is a measured browser blocker, not a browser execution claim.

## Independent consumer acceptance

M46 adds the [shared installed consumer](CONSUMER-ACCEPTANCE.md) to the three existing browser candidate jobs and the all-claimed-runners local path. The browser aggregate is a dependency of `repository-validation`; failed or skipped evidence explicitly fails that required check. Each group verifies complete API/pane, error, cancellation, recovery, active disposal and first/repeat observations for one identical npm candidate. Seven-day artifacts preserve reports and tested tarball bytes. Shared/package changes require both workflows and matching browser/local `M46_CANDIDATE_SHA256` values before merge. Single-language local dispatches retain their scoped suites and skip the shared aggregate when other claimed runtimes were not built. Browser Go and the local JavaScript prototype are excluded from general library runner claims; their existing checks remain.
