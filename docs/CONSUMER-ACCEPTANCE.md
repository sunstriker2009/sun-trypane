# Independent consumer acceptance

M46 uses a small application installed outside the repository from `npm pack`. It imports public package exports only, type-checks with the installed declarations and bundles without source-tree imports or compiler binaries. The [consumer fixture](../examples/independent-consumer/README.md) uses the same controls and configuration for these candidate claims:

| Language | Environment | Public adapter | Runtime provisioning |
| --- | --- | --- | --- |
| JavaScript | Browser | `sun-trypane/adapters/javascript` | Separate QuickJS frame/worker/Wasm archive; exact permitted application origin. |
| C# | Browser | `sun-trypane/adapters/csharp` | Separately hosted isolated compiler/runtime frame; exact permitted application origin. |
| Python | Browser | `sun-trypane/adapters/python` | Separate pinned Pyodide opaque-frame runtime; required CSP and script integrity. |
| C# | Local Node/Docker | `sun-trypane/adapters/csharp-local` | Verified CLI archive, absolute trusted runner path and pinned image. |
| Python | Local Node/Docker | `sun-trypane/adapters/python-local` | Verified CLI archive, absolute trusted runner path and pinned image. |
| Go | Local Node/Docker | `sun-trypane/adapters/go-local` | Verified CLI archive, absolute trusted runner path and pinned image. |

C# browser acceptance is limited to the existing trimmed runtime. A separate numeric-parsing probe compiles but reports a generic invocation exception; the inner cause is unavailable. The report retains this result, while the supported sample uses input-driven conditional arithmetic. Framework reference availability does not establish full method compatibility. See the [C# guide](CSHARP-RUNNER.md).

Browser Go remains unsupported because of the [compiler/filesystem blocker](GO-RUNNER.md). The local JavaScript CLI is a prototype, without a general library adapter claim. Regex operations, compilation-only tools and type checkers retain their separate contracts. The package remains private and unpublished.

## Reproduce the checks

Run `npm ci` and `npm run build` in a checkout. The existing per-language package proofs produce the independent runtime archives under `dist/package/`. Build/provision them with the commands in the [JavaScript](JAVASCRIPT-RUNNER.md), [C#](CSHARP-RUNNER.md), [Python](PYTHON-RUNNER.md) and [Go](GO-RUNNER.md) guides, including pinned Docker images for local execution. Install Playwright 1.56.1 and Chromium, then run:

```sh
node tools/consumer-browser-smoke.mjs javascript
node tools/consumer-browser-smoke.mjs csharp
node tools/consumer-browser-smoke.mjs python
node tools/consumer-local-smoke.mjs
```

Each proof packs the candidate and installs its tarball offline into a fresh temporary application, with lifecycle scripts disabled. Browser imports contain no Node-only adapters. The local app sends bounded JSON requests to its same-origin loopback server; the trusted server alone chooses absolute CLI paths and uses the public Node adapters. No guest-supplied executable/image path is accepted. Runtime artifacts are extracted independently and checked with the installed manifest CLI against the expected protocol, bundle ID and library version. Verify the externally retained archive checksum before provisioning, as described in [runtime distribution](RUNTIME-DISTRIBUTION.md).

JavaScript and Python exercise nested app paths and separate loopback runtime origins. The C# check uses the existing HTTPS runtime and fulfills the independent application at a permitted Pages origin in Chromium. This tests a real HTTPS runtime through an independently installed app; it does not deploy that app. The existing C# candidate suite separately verifies live runtime assets and headers. There is no new runtime/editor deployment here.

## Evidence and scope

Every claimed combination exercises a changed sum program with preset input through both API and pane. The input yields `42` and is explicitly filled by the proof. It checks compilation/script errors, active cancellation, retained source/input, fresh success after failure/cancellation, navigation during active work and a successful run after that teardown. Browser checks wait for iframe/worker removal; local checks wait for Docker container cleanup. The local server also rejects a wrong-origin POST. The existing language suites remain responsible for deeper sandbox, deadline, output and memory-limit assertions.

Reports record the actual browser version, source checkout SHA, library version, exact npm tarball SHA-256, runtime provisioning and first/repeated action timings for API and pane. These timings include lazy startup and UI completion in a fresh browser context. Each action gets a fresh worker/runtime or container. They do not establish a controlled cold cache, cache hit, bandwidth baseline or speed guarantee. Timing values are observations, not pass/fail thresholds.

The required browser aggregate rejects absent or duplicate runner claims, incomplete checks, invalid observations, mismatched package/source/version identity and retained tarball bytes that differ from the tested package. The local aggregate applies the same rules to all three local adapters. Before merging a shared change, both workflow groups must pass and their `M46_CANDIDATE_SHA256` values must match. A single-language local dispatch skips the shared aggregate; shared/package changes select all four local language suites.

CI retains `m46-browser-consumer-acceptance`, three `m46-browser-evidence-*` artifacts and `m46-local-consumer-acceptance` for seven days. Per-language runtime archives remain in their existing candidate artifacts. Save required release evidence before retention expires. The reports describe Linux/Docker and desktop Chromium at a narrow viewport. They do not certify Safari, a physical phone, other browsers, another Docker host or a new HTTPS Python deployment. Device and host acceptance remains separate.

M47 still requires package ownership/name, license and release configuration decisions, release review, registry publication approval and verification of installation from the registry. M46 does not publish anything or imply those decisions are complete.
