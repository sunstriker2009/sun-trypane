# Python Regex runner

The first Python use case is CodeFolio's Regex reference: compile/validate a pattern, search for the first match, or inspect up to 100 matches with numbered/named captures. This follows the runner playbook's built-in-operation path. Request strings are passed as arguments to a fixed Python function; they are never interpolated into Python source. General Python script execution, pip packages and CodeFolio migration are separate work.

## Runtime and build

Pyodide **314.0.8**, with CPython **3.14.2**, uses the same core archive and SHA-256 checks as CodeFolio. `install-runtime.sh` verifies the archive and both upstream licenses before extraction. The resulting worker and all runtime assets are served together; no runtime CDN or source-upload endpoint is used.

```sh
npm ci
npm test
bash prototype/browser-python/build.sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/demo/python-regex.html`. The Python runtime loads only after Run. A healthy worker is reused. Cancel, execution timeout, load failure and page teardown terminate the worker; a later Run recreates it. This is a fixed Regex operation, not an audited interpreter sandbox.

## Adapter contract

```js
import { RegexAdapter } from './dist/src/adapters/regex.js';
const adapter = new RegexAdapter(new URL('./dist/browser-python/regex-worker.mjs', location.href));
```

Use it with `mountTryPane` or `RunController`. Input is `{ pattern, text, mode }`, where mode is `first`, `all` or `validate`. Results use the existing Regex schema: `match`, `no-match`, `invalid`, `timeout`, `error`, or `valid` for validation. Matches include text, UTF-16 start index, nullable capture values and named captures; `groupNumbers` begins at 1. Python's `re.finditer` behavior is preserved for empty matches. Validate does not search the supplied text.

The common Regex adapter now also supports C# validation using its existing `RegexRunner.Validate` operation. Existing matching behavior is preserved.

## Bounds and evidence

- Pattern and text: at most 10,000 UTF-16 code units and 32 KiB UTF-8 each, enforced in the Python worker.
- At most 128 capture groups per pattern. Match records are accumulated under a 900,000-byte serialized budget before the final 1 MiB response check.
- At most 100 returned matches; the worker checks a 101st match to identify truncation.
- Serialized result: at most 1 MiB UTF-8 before posting. This bounds returned data; an individual match can allocate memory before its size check.
- Adapter: 30-second loading deadline and 2-second execution deadline, measured independently on the host. Python `re` can backtrack indefinitely; the outer deadline terminates its worker.
- No enforced total Wasm/browser memory cap and no phone-specific performance baseline.

`tests/browser/python-regex-smoke.mjs` exercises the actual Wasm runtime under a nested path, at a mobile viewport. It checks lazy loading, first/all/empty matching, Python named and optional groups, supplementary-Unicode offsets, validation, invalid patterns, truncation, warm reuse, deadline and cancellation recovery, loading cancellation and page-close cleanup. CI retains `dist/python-regex-report.json`. Device-specific acceptance remains unverified.

Rollback removes the demo link and Python runtime staging; existing C#/Go/JavaScript examples remain independent. To integrate CodeFolio later, pin the verified TryPane source and preserve its editor, saved cases and platform-specific Regex semantics.

Sources: [Python re](https://docs.python.org/3.14/library/re.html), [Pyodide API](https://pyodide.org/en/314.0.8/usage/api/js-api.html), and CodeFolio's `tools/regex-preview/install-python-runtime.sh` and `wwwroot/python-regex.mjs`.
