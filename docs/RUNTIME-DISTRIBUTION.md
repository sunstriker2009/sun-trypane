# Runtime distribution contract

TryPane's execution library and its language runtimes are independently provisioned. A consumer must be able to install the library and serve the selected runtime without using a particular editor, application or shared runtime service. This contract defines the M40 design for the npm candidate and later language releases. The [script execution API](SCRIPT-EXECUTION.md) defines requests and lifecycle; it does not download or deploy runtime bundles automatically.

## Distribution decisions

- Ship an ESM npm library with TypeScript declarations and explicit entry points for the controller, optional pane/styles and individual adapters. Importing the controller or pane must not import a language runtime. The [package candidate](PACKAGE-CANDIDATE.md) defines public export paths. Registry name ownership remains a publication prerequisite; the candidate stays private.
- Distribute heavy workers, Wasm, compiler metadata and engine support files as separate, versioned static runtime archives. The first candidate uses release/build artifacts rather than adding a required npm dependency for every language. Later runtime npm packages may be evaluated separately.
- Hosts explicitly select and configure an adapter. Runtime loading begins on a run; the library must not prefetch all languages, silently fetch from a public CDN or fall back to a different engine. Consumers may deliberately preload a selected runner as a later optional feature.
- Runtime archives contain all assets needed by their advertised capability, including licenses and version/provenance metadata. Build-time engine downloads are allowed with pinned versions and integrity verification. Normal execution uses the provisioned files; it does not fetch packages or upload source to a compilation endpoint.
- Use immutable runtime directories identified by bundle version and source/build identity. Publish a new directory for an upgrade; never overwrite a published worker while retaining its old URL. Retain the previous compatible library/runtime pair for rollback.

## Configuration and isolation

| Deployment mode | Host configuration | Required behavior |
| --- | --- | --- |
| Worker-based operation or checking | Absolute worker URL within a complete static bundle | Preserve worker-relative asset paths. Use the documented origin and worker policy. Existing examples generally serve these workers on the host origin. CORS alone does not make a module worker portable to another origin. |
| Editable browser execution | Absolute frame URL on a separate, credential-free HTTPS runner origin | The runner permits the exact app origin in its message gate and frame-ancestors response header. Each run has its own message port and disposable worker/frame. Keep app sessions, private files and write endpoints off this origin. |
| Local console execution | Explicit local CLI/container configuration | Docker and the supported local toolchain remain prerequisites. Browser Wasm assets do not replace a local runtime. Do not expose the loopback editor service as a public execution API. |

A configurable URL selects a compatible, trusted bundle; it is not permission to load an arbitrary user-supplied runtime. Keep URLs in reviewed application configuration, outside script text, editor fields and query parameters. Origin matching includes scheme, hostname and port; it cannot restrict sibling paths on the same origin. Avoid shared app origins when path-level trust separation is required.

The browser adapter can be called without the pane and still requires browser facilities. The library does not host a runner service for consumers. A new host must provision the required static origin and policies itself.

### Existing API entry points

These are current compiled source paths, not future npm imports:

```js
import { RegexAdapter } from './vendor/trypane/src/adapters/regex.js';
import { createJavaScriptScriptAdapter } from './vendor/trypane/src/adapters/javascript-script.js';

// The complete Regex runtime tree is already installed under this base URL.
const regex = new RegexAdapter(new URL('regex-worker.mjs', configuredRegexBaseUrl));
// The separately provisioned frame must explicitly permit this app's origin.
const javascript = createJavaScriptScriptAdapter(new URL(configuredRunnerFrameUrl));
```

Do not mix files from different bundles. Keep the .NET framework directory next to its loader, the matching Go wasm_exec.js next to its Wasm binary, and all Pyodide support files in their installed version directory. Specialized Regex/checking bundles do not gain general script execution merely by being redistributed.

## Current bundle inventory

| Bundle / capability | Build or package source | Files and metadata that must travel together |
| --- | --- | --- |
| C# Regex operation | [Versioned bundle script](../tools-package-preview.sh); [integration guide](INTEGRATION.md) | Archive root trypane-regex-VERSION/: src/, runtime/wwwroot/regex-worker.mjs, complete runtime/wwwroot/_framework/ and manifest.json containing version/sourceCommit. This is the v0.1.0 operation bundle. |
| Editable JavaScript | [Candidate build and staging](../prototype/browser-javascript/editable/README.md) | host/ and runner/ trees, SOURCE-COMMIT.txt; runner frame.html/frame.mjs, worker.mjs, quickjs.wasm, VERSIONS.json and QuickJS license files. The runtime metadata pins QuickJS packages 0.32.0 and esbuild 0.28.2. |
| Editable C# candidate | [Candidate guide](../prototype/browser-csharp/runner-host/EDITABLE-PREVIEW.md) | host/, runner/ NGINX configuration and complete runtime/ tree; manifest.json identifies sourceCommit and editable variant. It is a hosting candidate, not an accepted live general executor. |
| Python Regex operation | [Builder](../prototype/browser-python/build.sh); [installer](../prototype/browser-python/install-runtime.sh) | regex-worker.mjs, regex.py, VERSIONS.json and _python/314.0.8/ with Pyodide modules, Wasm, lockfile, standard library and both license files. Installer verifies the core archive and licenses; CPython is 3.14.2. |
| PCRE2 Regex operation | [Builder](../prototype/browser-pcre2/build.sh); [installer](../prototype/browser-pcre2/install-runtime.sh) | regex-worker.mjs, operation.mjs, VERSIONS.json and complete installed _pcre2/10.49.3/ package subset, including LICENSE/NOTICE. Wasm is embedded in dist/pcre2.js; no separate Wasm fetch is needed. |
| Go operations/checkers | [Operations build](../prototype/browser-go/build.sh); [checker package](../prototype/browser-go/typecheck/package.sh) | Matching Go Wasm/wasm_exec.js, workers and required compiled host files. Type-checker archive also has sdk.txt and SOURCE-COMMIT.txt. Preserve its nested worker path and embedded compiler metadata. This does not provide editable browser Go execution. |

These formats remain supported at their documented source pins. The npm candidate adds a common manifest and provisioning CLI for its editable JavaScript runtime. Mapping every historical builder to that manifest remains per-runner work; existing source-pinned consumers are unchanged. Full inventories and compatible-library metadata are not supplied by every historical builder.

## Runtime manifest target

The package candidate implements a machine-readable runtime manifest and verifies it from the packed consumer. This section specifies its fields; browser adapters do not automatically read this manifest, verify every fetched asset or negotiate protocol compatibility from it.

| Field | Contract |
| --- | --- |
| schemaVersion | Integer 1 for the initial manifest schema. Reject unsupported schema versions in provisioning tools. |
| bundleId / bundleVersion | Stable capability-specific identity and semantic bundle version. Distinguish script, compile-only and operation bundles even for the same language. |
| sourceCommit / buildVariant | Full source commit plus explicit fixed/editable/compiler/operation variant. Identify the exact tested build, not just the branch. |
| libraryCompatibility | Tested library version/range and adapter contract version. A bundle version is independent of library and upstream engine versions. |
| protocol | Exact wire-protocol identifier/version. For current editable JavaScript, the request type is trypane-js-editable-v1. Existing unversioned protocols must be labeled as source-pinned until versioned. |
| engines / toolchain | Exact engine/compiler/SDK versions and build options affecting compatibility or limits. Record Go SDK and matching wasm_exec.js; preserve .NET publish metadata and boot resources. |
| entry / deployment | Deployment mode and relative worker or frame entry path; required headers and origin placeholders. Public origin addresses belong in deployment configuration, not the portable bundle identity. |
| assets | Complete relative path inventory with SHA-256 digests and sizes. Reject traversal/absolute paths and verify before serving. Include loaders and support files, not only Wasm. |
| licenses | Included notice/license paths and associated upstream components. Redistribution must retain applicable notices. |
| capabilities / limits | Operation kind, supported language/APIs and exact limit values, units, enforcement scopes and known gaps. Match the adapter's advertised capabilities. |

Hash the immutable archive and retain that digest outside the archive alongside its source identity and validation report. A manifest checksum identifies bytes; it does not establish publisher trust by itself. Source/build provenance and the configured distribution channel remain part of verification. A provider-specific inventory such as the existing hosted JavaScript version.json supplements the portable manifest; it does not replace it.

Initial library packaging must not promise a runtime-integrity check that is not implemented. Today the engine installers verify selected upstream downloads, npm ci uses lockfile integrity, and deployment tests inspect selected deployed assets. These are different guarantees from checking every response in the visitor's browser.

## Serving requirements

- Serve HTML as text/html, .js/.mjs as text/javascript, .wasm as application/wasm and JSON as application/json. Set X-Content-Type-Options: nosniff. Apply correct content encoding and preserve binary bytes. PCRE2's embedded Wasm remains JavaScript content.
- Serve static runtime assets read-only and without a login requirement. Check actual response headers and redirects. A deployment must not introduce executable HTML transformations that change reviewed frame bytes. Do not assume a hosted origin is cookie-free; verify that it cannot receive app authentication cookies or access app data.
- For editable JavaScript, retain the existing separate-origin frame and worker CSP. The worker needs script-src 'self' 'wasm-unsafe-eval', connect-src 'self' to load its Wasm, and worker-src 'none'. The frame permits scripts/workers from itself and the exact configured frame ancestor. Do not add native unsafe-eval or expose browser/network APIs to the guest.
- C# editable execution has its own reference server configuration. Use the [packaged configuration](../prototype/browser-csharp/runner-host/runner.conf.template); JavaScript headers are not a universal recipe. Deploy each engine with its reviewed worker/frame policies.
- No baseline requirement for cross-origin isolation is introduced by this contract. A future shared-memory/threaded runtime must explicitly specify and verify its additional COOP/COEP/CORP requirements before adoption. Do not add permissive CORS as an isolation workaround.

### Caching and failure recovery

Immutable, byte-stable assets may use long-lived caching only after their versioned paths and integrity are verified. Mutable pointers/configuration and deployment inventories should revalidate. The current hosted JavaScript runtime uses no-store, no-transform; retain that behavior for this deployment. Changing its caching requires separate deployment verification.

The browser may cache downloads, but worker/VM reuse is adapter-specific: Regex can reuse a healthy worker; editable JavaScript creates a fresh frame/worker/VM per run. A warm cache does not mean a persistent guest process. Loading, cancellation and timeouts must release active resources and permit a clean run without changing host input. Retry only on an explicit host action; never automatically re-execute a script after a transport failure.

For the current JavaScript adapter the host has a 15-second overall request deadline. The frame independently allows 15 seconds for worker startup and 5 seconds after readiness; the VM has a 2-second execution interrupt. The earliest applicable deadline wins. The guest allocator cap is 16 MiB and stack cap 64 KiB; these do not cap total browser or Wasm linear memory. Other runners retain their own documented deadlines and memory scopes.

## Provision, upgrade and roll back

1. Select a supported capability and pin the library source/version, runtime bundle/source variant and engine/toolchain. Obtain the exact verified artifact or build it from that source using its committed lockfile. CI artifacts can expire; retain the required release bytes and metadata before relying on them for restoration.
2. Verify archive identity, assets and notices. Extract into a fresh directory. Preserve relative paths; configure only documented app-origin/frame placeholders. Treat those substitutions and response headers as a deployment configuration overlay and record/verify the resulting served bytes separately from original artifact hashes.
3. Serve worker bundles with their documented layout, or provision the separate static runner origin. Point the application's adapter at that exact worker/frame URL. No consuming product needs to provide the runtime. Lazy-load only the chosen adapter's assets.
4. Verify the complete package at a nested application path: actual MIME/CSP/origin gates, valid and invalid input, supported APIs, bounds, cancellation during loading/execution, stale result suppression, cleanup and fresh rerun. Verify that no unselected runtime or runtime CDN is requested. Record CI browser evidence separately from real HTTPS/mobile results.
5. Upgrade by staging a new immutable bundle and compatible library together. Test the pair before switching app configuration. An incompatible protocol/asset mismatch must fail; it must not use a different engine silently.
6. Roll back the app configuration to the retained library/runtime pair. Dispose old controllers and reload the affected pane/page so existing workers and module caches cannot mix generations. Keep the previous origin available until active clients are drained. Do not remove a shared runtime still used by another installed library version.

## M40 delivery and implementation boundaries

This contract selects separate runtime archives and explicit URL configuration, documents the existing provisionable bundles and establishes the manifest/compatibility requirements for M41. A clean extracted JavaScript candidate contains both host and runtime, their compiled imports, Wasm, source marker and license/version records; it has no dependency on an external application repository. Existing CI verifies this archive on separate test origins and against the current hosted runtime.

M41 delivers npm exports, portable manifest/integrity tooling and the clean JavaScript package-consumer proof. M42–M45 productize language-specific runners; M46 provides independent consumer acceptance for each claimed release combination. This design does not publish an npm package, create a hosted runtime service or broaden the capabilities of an operation-only bundle.

### Fixed JavaScript Regex worker

Serve `runtime/javascript-regex/regex-worker.mjs` from the installed package as
a browser module worker and pass its URL to `RegexAdapter`. It accepts pattern
and text strings and the fixed operations `first`, `all`, and `validate`.
It does not evaluate editable JavaScript. It uses native ECMAScript RegExp with
UTF-16 indices, limits each field to 10,000 UTF-16 units, and returns up to
100 matches within a bounded result size. The adapter owns cancellation and
the run deadline, terminating the worker if needed.
