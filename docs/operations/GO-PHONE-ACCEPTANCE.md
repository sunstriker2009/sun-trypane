# Go type checker: phone acceptance

**Accepted by the owner · November 28, 2026.** After providing Chrome and Safari reports from an iPhone, the owner confirmed “All good. Next”. This accepts the hosted type-checking pane for listing as a separate demo. The syntax/formatting checker remains available independently.

## Tested deployment

- Source commit: `54669c7821e7af18e4638409bbda41eb7b5e513a` ([PR #44](https://github.com/sunstriker2009/sun-trypane/pull/44)).
- [Main CI and Pages deployment](https://github.com/sunstriker2009/sun-trypane/actions/runs/46199136667) passed. The live page, source marker, worker, editor module and Wasm asset returned HTTP 200 with the expected MIME types.
- Runtime built with Go **1.26.11** for js/wasm. The SDK report's `linux/amd64` describes the build host, not the phone.
- [Accepted checker](https://sunstriker2009.github.io/sun-trypane/previews/go-types/). Retain this URL when listing it among the demos.

## Owner-supplied observations

| Browser, as reported by user agent | Viewport | Observed result | Adapter timing |
| --- | --- | --- | --- |
| Chrome on iPhone, CriOS 158.0.8127.35 | 430 × 745 | First observed run found a type error. Eight subsequent checks passed. | First: 702 ms total, 656 ms loading, 45 ms checking. Repeats: 89–103 ms total; median 99.5 ms. |
| Safari, Version/26.6.1 | 430 × 775 | A cancelled attempt was followed by a successful fresh check in the same reported session. | Cancellation: 214 ms. Next check: 1,186 ms total, 1,140 ms loading, 46 ms checking. |

These timings cover adapter loading/checking and worker creation. They exclude input capture and result rendering. Each check uses a fresh worker; browser asset caching can affect loading. The first observed run is not a verified cold-cache measurement. Network/cache conditions were not supplied, so these samples do not establish comparable browser benchmarks.

All Wasm byte fields were null in both phone reports. Actual compressed transfer remains unknown; null is not zero. Neither report measures memory consumption or proves a memory cap. Safari's report establishes cancellation and successful recovery; it does not independently show a type-error result or every diagnostic/limit case. Existing native and Chromium checks cover those automated cases. Preserve these limits when citing the acceptance.

## Scope and follow-up

The accepted demo checks one file with direct imports limited to `fmt`, `strings`, `math` and `strconv`. It does not compile or execute submitted code. The 8 KiB source limit, 20-diagnostic limit, cancellation and deadlines remain unchanged. The larger runtime loads only when checking types, so browsing the index or using the syntax checker does not fetch it.

Keep the local report available for troubleshooting. Actual transfer, verified cold-cache performance and quantitative memory measurements remain follow-up work, not completed measurements. Editable Go browser compilation/execution, broader imports and multiple files are separate milestones that need a concrete host use case and their own feasibility evidence. C# editable hosting remains deferred under its existing origin and approval requirements.
