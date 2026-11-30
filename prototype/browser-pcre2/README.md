# PCRE2 Regex runner

This is the next built-in Regex backend for CodeFolio's TryPane migration. It matches and validates raw PCRE2 expressions with `pcre2-wasm` **10.49.3**, using the same package and SHA-256 archive pin as CodeFolio. It follows the runner playbook's fixed-operation path; requests are pattern/text arguments, never executable JavaScript source.

## Build and run

```sh
npm ci
npm test
bash prototype/browser-pcre2/build.sh
node prototype/browser-pcre2/check.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/demo/pcre2-regex.html`. Runtime modules and embedded Wasm are served locally; no runtime CDN is used. The installer verifies SHA-256 `58f11ec03db3c0dacaef518c9ada186608b5a3819a19f6cdd598c0edda2238f6` before extracting the package, including its LICENSE and NOTICE. `VERSIONS.json` records the package, archive hash and source commit. The binary is embedded in the runtime's `dist/pcre2.js`; there is no separate Wasm fetch or MIME requirement for this package.

## Shared adapter

```js
import { RegexAdapter } from './dist/src/adapters/regex.js';
const adapter = new RegexAdapter(new URL('./dist/browser-pcre2/regex-worker.mjs', location.href));
```

Use with `mountTryPane` or `RunController`. Input is `{ pattern, text, mode }` with `first`, `all` or `validate`. Results use the shared Regex schema with numbered/named captures, nullable unmatched values, UTF-16 indices and `groupNumbers`. The new `limit` status identifies PCRE2 match/depth/heap resource errors; it is distinct from the host's `timeout` and from invalid expressions.

The runner preserves CodeFolio's **UTF-only** compile mode. UTF mode handles Unicode encoding but does not implicitly enable UCP character classes. Use properties such as `\p{L}`, or explicitly request UCP in the pattern when needed. Expressions are raw, without PHP delimiters. PCRE2's empty-match iteration and `\K` behavior come from the upstream iterator and are tested; this is not JavaScript RegExp emulation.

The runtime loads on Run. Healthy workers remain warm. Compiled patterns are destroyed in `finally`; ending iteration closes the native iterator's subject buffers. Engine-limit/compile-error results permit reuse. Large capture workloads can exceed the host deadline even when native match limits are set; a real stress case verifies worker termination and a fresh successful run. Cancel, host timeout, startup failure and pane teardown terminate the worker and allow a fresh run.

## Limits

- Pattern and text: at most 10,000 UTF-16 units / 32 KiB UTF-8 each.
- At most 128 capture groups, 100 returned matches and 900,000 bytes of accumulated serialized match records. A 101st match sets truncation.
- Final posted result: at most 1 MiB UTF-8. Native matching/serialization can allocate temporary data before these output checks.
- PCRE2 match limit **100,000** and depth limit **1,000**, passed to each iterator search. Engine codes -47, -53 and -63 become `limit`; a subsequent normal operation must succeed.
- Shared adapter deadlines: 30 seconds for loading and 2 seconds for an operation. These are host timers, independent of native engine limits.
- No claimed total browser/Wasm-memory cap, cold-cache phone timing or device-specific acceptance. The package's default heap limit is not presented as a process-memory cap.

`check.mjs` tests the real packaged Wasm operation, including repeated recovery and result bounds. `tests/browser/pcre2-regex-smoke.mjs` tests the staged demo under nested paths at 390×844, with capture inspection, validation, engine limits, reuse, loading cancellation/failure recovery, local-only requests and page-close cleanup. CI retains `dist/pcre2-regex-report.json` with the existing preview artifact. Match execution can complete before a user clicks Cancel; generic active-operation cancellation is also covered by the shared adapter and Python suites; this suite separately forces a real PCRE2 host timeout and recovery.

Rollback removes the PCRE2 demo link and runtime staging. The CodeFolio editor migration, native JavaScript and Go Regex backends remain separate work.

Sources: [pcre2-wasm](https://github.com/gudoshnikovn/pcre2-wasm), [PCRE2 API and limits](https://www.pcre.org/current/doc/html/pcre2api.html), and CodeFolio's `tools/regex-preview/install-pcre2-runtime.sh` / `wwwroot/pcre2-regex.mjs`.
