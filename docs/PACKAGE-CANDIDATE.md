# npm package candidate

TryPane 0.2.0-dev.0 is a private, source-built npm candidate named `trypane`. The owner selected npm publishing account `sunsurfer` and Apache-2.0 licensing. The complete [LICENSE](../LICENSE) and [NOTICE](../NOTICE.md) ship in the tarball. The package retains `private: true` until registry account/name verification, final release validation and separate publication approval. Package metadata alone does not assign registry ownership. See [release preparation](NPM-RELEASE.md).

## Build and install

Use Node.js 24 and the committed lockfile:

```sh
npm ci
npm test
npm pack --pack-destination dist/package
```

Create dist/package first if it does not exist. npm pack runs the TypeScript build through prepack. Copy the resulting trypane-0.2.0-dev.0.tgz to an application and install that file:

```sh
npm install /path/to/trypane-0.2.0-dev.0.tgz
```

Installing the tarball requires no runtime dependencies or build hooks. Heavy language assets are excluded. A supported browser with a correctly provisioned runner is still needed for browser execution. The package is ESM-only; CommonJS require is not supported.

| Public import | Contents |
| --- | --- |
| trypane or trypane/core | RunController and exported execution/adapter types; no pane or runtime import |
| trypane/pane | mountTryPane and pane types |
| trypane/adapters/javascript | createJavaScriptScriptAdapter and readonly JavaScript capabilities |
| trypane/adapters/regex | Existing specialized RegexAdapter and Regex types |
| trypane/adapters/csharp | C# browser script adapter for the editable hosting candidate |
| trypane/adapters/csharp-local | Node-only adapter for a separately provisioned local C# CLI |
| trypane/styles.css | Optional scoped pane CSS; no body/root/editor styles |

Do not import internal dist paths from an application. Source-pinned repository guides remain available, but package consumers should use these exports. Loading an adapter module does not fetch its runtime. Core imports do not initialize the DOM; constructing/running the JavaScript browser adapter does require it.

For the supported APIs, limits, outcomes and browser/local differences, see the [JavaScript runner guide](JAVASCRIPT-RUNNER.md).

See the [C# runner guide](CSHARP-RUNNER.md) for local provisioning and the browser candidate's remaining hosting prerequisites.

## Use from application code

```ts
import { RunController, type ScriptRequest } from 'trypane';
import { createJavaScriptScriptAdapter } from 'trypane/adapters/javascript';

const adapter = createJavaScriptScriptAdapter(new URL(configuredRunnerFrameUrl));
const controller = new RunController(adapter, state => {
  if (state.status === 'succeeded') showResult(state.result);
});
const request: ScriptRequest = {
  language: 'javascript', source: 'console.log(readAll().toUpperCase());', stdin: 'hello',
};
await controller.start(() => request);
// Dispose once when the application's owner/view is removed.
controller.dispose();
```

For controls, import mountTryPane from trypane/pane and the optional stylesheet through your bundler. Pass a separate adapter instance, readInput, renderResult and describeResult. Inspect ScriptResult.outcome: a succeeded controller state means the adapter returned a result, including script-error outcomes. Preserve host input and wire cleanup to the host lifecycle. The [script contract](SCRIPT-EXECUTION.md) defines cancellation, diagnostics, limits and unsupported features.

The repository's examples/package-consumer fixture uses only these public imports. npm run test:package packs the candidate, installs it offline into a temporary independent application with scripts disabled, type-checks it, bundles its imports from the installed package, provisions a separate runtime and verifies real programmatic and pane execution. CI retains the exact package, runtime archive, external runtime checksum and report. `node tools/package-consumer-smoke.mjs --static-only` performs installation, declarations, bundle-closure and manifest checks without claiming browser verification.

## Provision and verify runtime assets

The library does not supply a default runtime service. The candidate proof builds a separate JavaScript runtime archive with its own source, engine and license records. Obtain the matching verified artifact, verify its externally retained checksum, then extract it into a fresh directory. Preserve paths and configure the permitted application origin and frame URL as described in the [distribution contract](RUNTIME-DISTRIBUTION.md). The runner must permit the app's exact origin; configuring a URL in the library does not change the server's origin policy.

The installed package includes a Node.js provisioning CLI:

```sh
npx --no-install trypane-runtime-manifest create ./runner ./metadata.json
npx --no-install trypane-runtime-manifest verify ./runner ./expectations.json
```

The CLI's metadata shape follows the runtime manifest fields in RUNTIME-DISTRIBUTION.md. Expected identity is supplied independently; for the JavaScript candidate an expectations file has this shape:

```json
{
  "bundleId": "javascript-script",
  "protocol": "trypane-js-editable-v1",
  "libraryVersion": "0.2.0-dev.0"
}
```

Create runs once on a fresh bundle, before deploying or substituting origin placeholders. It records every regular asset's size/SHA-256, source identity, protocol, tested library versions, deployment requirements, capabilities and notices. Verify rejects changed, missing or unlisted files, unsafe paths, symlinks, duplicate records, unsupported schemas and supplied compatibility mismatches. Verification without an expectations file checks self-consistency only; it does not establish trusted provenance or compatibility. Retain the trusted artifact checksum and source identity outside the bundle.

The consumer proof creates and verifies a JavaScript manifest using the installed CLI. Generic manifest tooling is available for additional bundle roots, but automatic manifest mapping for every historical runtime is not delivered by this candidate. The browser adapter does not automatically read manifests, hash fetched responses or negotiate versions. Apply the CLI during provisioning and separately verify actual HTTPS headers and post-substitution bytes. A manifest does not enforce its advertised CSP or limits; the runner and deployment tests do.

The npm archive is independently installable; runtime artifacts still require explicit provisioning. This candidate does not publish to npm, deploy a new runner or change the capabilities of Python, Go or C# browser execution. The [independent consumer acceptance](CONSUMER-ACCEPTANCE.md) covers the current six runner/environment combinations; registry release acceptance remains separate.

## Local Python adapter

`trypane/adapters/python-local` exports `createPythonLocalAdapter` and its capabilities, with TypeScript declarations. It requires a separately provisioned absolute CLI path, Node.js 24 and the pinned Docker image. The [Python guide](PYTHON-RUNNER.md) covers installation, limits, independent API/pane consumer proof and browser limitations. Its runtime binaries are not included in the npm tarball.

## Isolated browser Python adapter

`trypane/adapters/python` exports `createPythonScriptAdapter` and browser capabilities with declarations. It requires an independently provisioned runtime frame/assets on a separate credential-free origin. The [Python guide](PYTHON-RUNNER.md) and [candidate hosting contract](PYTHON-BROWSER.md) explain opaque origin isolation, exact headers, guest FFI limitations, scoped memory/output/deadline bounds and installed API/pane acceptance. Heavy interpreter assets remain outside the npm package. The candidate is not a deployed runtime or registry release.

## Local Go adapter

`trypane/adapters/go-local` exports `createGoLocalAdapter` and capabilities with declarations. It requires Node.js 24, Docker and a separately provisioned trusted absolute CLI path. The [Go guide](GO-RUNNER.md) covers limits, image/source provenance, independent API/pane acceptance and the measured stock browser compiler/filesystem blocker. No general browser Go export or compiler service is provided.
