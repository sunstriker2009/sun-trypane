<!-- SUN BRANDING START -->
# TryPane by Sun

![TryPane by Sun](branding/assets/readme-banner.png)
<!-- SUN BRANDING END -->

TryPane is a standalone library of reusable components for **bounded, single-file script execution across multiple languages**, with an embeddable **Try It** pane and a programmatic execution API.

## Product scope and distribution goal

The goal is to ship TryPane as an **npm package library** that any compatible application can integrate. Hosts can use the execution API without mounting the pane, or embed the pane alongside their own editor. The library targets any compatible application, without requiring a particular host product.

TryPane owns its execution components, adapters and runtime distribution configuration. It must not require another product to be installed, deployed or available to serve Wasm assets. Hosts may self-host the required runtime assets or configure a compatible isolated runner origin, subject to each adapter's documented requirements.

General execution means user-editable, single-file scripts with explicit supported APIs and bounds on input, output, execution time and memory where enforceable. Each runner must document the scope of its limits. Regex matching and other fixed operations remain useful adapters and examples; they do not define the product's execution boundary.

**Package identity:** `trypane`, intended npm publisher `sunsurfer`, licensed under [Apache-2.0](LICENSE). Registry ownership and publication remain pending; see [release preparation](docs/NPM-RELEASE.md).

**Current delivery:** the private 0.2.0-dev.0 npm candidate can be packed and installed from a tarball; registry publication is still planned. The v0.1.0 release is a versioned Regex bundle, not the completed general execution library. Language and environment support varies: JavaScript has a hosted editable browser trial; C# and JavaScript have local console prototypes; Go has a local library adapter; Python has local CPython and isolated browser library candidates; C# browser execution has an isolated HTTPS trial with candidate CI verification; browser Go checking and the public Python Regex demo remain specialized tools; the editable Python browser candidate is not deployed. See the [capability baseline and revised roadmap](docs/roadmap/MILESTONES.md#revised-roadmap--standalone-execution-library).

[JavaScript runner](docs/JAVASCRIPT-RUNNER.md) · [C# runners](docs/CSHARP-RUNNER.md) · [Python runner](docs/PYTHON-RUNNER.md) · [Go runner](docs/GO-RUNNER.md) · [npm package candidate](docs/PACKAGE-CANDIDATE.md) · [Script execution API](docs/SCRIPT-EXECUTION.md) · [Runtime distribution](docs/RUNTIME-DISTRIBUTION.md) · [Development milestones](docs/roadmap/MILESTONES.md) · [Runner playbook](docs/operations/RUNNER-PLAYBOOK.md)

## Examples by use case

| Use case | Example | Where it runs |
| --- | --- | --- |
| Embed TryPane in a host | [C# Regex](https://sunstriker2009.github.io/sun-trypane/demo/regex.html) | Browser |
| Show live progress and diagnostics | [Live batch output](https://sunstriker2009.github.io/sun-trypane/demo/batch.html) | Browser |
| Check editable C# and see compiler diagnostics | [C# compiler preview](https://sunstriker2009.github.io/sun-trypane/demo/csharp-check.html) | Browser, compilation only |
| Start a run from host code without mounting a pane | [Programmatic Regex](https://sunstriker2009.github.io/sun-trypane/demo/programmatic.html) and [source](demo/programmatic.ts) | Browser |
| Run editable C# in the browser | [C# script runner](https://sunstriker2009.github.io/sun-trypane/previews/csharp/) | Browser; isolated .NET/Roslyn runtime and preset input |
| Run editable C# through an editor or script | [Local C# editor and CLI](prototype/csharp/README.md) | Local Docker |
| Compact JSON with Go on a static site | [Go JSON compactor](https://sunstriker2009.github.io/sun-trypane/demo/go-json.html) | Browser |
| Check Go syntax and preview formatting | [Go source checker](https://sunstriker2009.github.io/sun-trypane/demo/go-check.html) | Browser |
| Check Go types with fmt, strings, math and strconv | [Go type checker](https://sunstriker2009.github.io/sun-trypane/previews/go-types/) | Browser; [phone acceptance](docs/operations/GO-PHONE-ACCEPTANCE.md) |
| Match and validate PCRE2 Regex | [PCRE2 Regex](https://sunstriker2009.github.io/sun-trypane/demo/pcre2-regex.html) | Browser; checksum-pinned PCRE2 Wasm |
| Match and validate Python Regex | [Python Regex](https://sunstriker2009.github.io/sun-trypane/demo/python-regex.html) | Browser; pinned Pyodide/CPython re |
| Run editable JavaScript examples | [JavaScript runner](https://sunstriker2009.github.io/sun-trypane/previews/javascript/) | Browser; synchronous QuickJS with preset input and bounded execution |
| Run a Go console snippet through an editor or script | [Local Go editor and CLI](prototype/go/README.md) | Local Docker |
| Run one Python file through the API, pane or CLI | [Python local runner](docs/PYTHON-RUNNER.md) | Local Docker, CPython 3.14.2 |
| Run one JavaScript console file with preset input | [Local JavaScript editor and CLI](prototype/javascript/README.md) | Local Docker, Node.js 24 |
| Verify the isolated browser runner | [Fixed C# execution probes](prototype/browser-csharp/runner-host/README.md) | GitHub Actions |

The [demo site](https://sunstriker2009.github.io/sun-trypane/) groups the public examples. CI tests the staged site before publishing it to GitHub Pages.

## Run the demo locally

Use Node.js 24 and Python 3. From the repository root:

```sh
npm ci
npm test
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/demo/>. Edit the sample, select **Run**, then try cancelling and running again. Use **Simulate failure** to check error recovery. The demo uses a fake runner that echoes the submitted text and counts its characters.

Open <http://127.0.0.1:8000/demo/batch.html> for incremental output from a built-in text batch operation. Try cancelling, resetting or editing the input while it runs.

## Embed the pane

Import `mountTryPane` from the compiled `dist/src/pane.js` module. Pass a host element and options with `readInput`, a runner adapter, and `renderResult`. `readInput` returns a snapshot when the user selects **Run**. The adapter receives the same run ID and abort signal for both `load` and `run`. Use the cleanup function returned by `mountTryPane` when removing the pane.

For incremental output, set `showOutput: true` and call `context.emit({ kind, text })` with `progress` or `diagnostic`. The pane displays entries in arrival order as plain text, with a limit of 100 entries and 512 UTF-16 code units per entry. Output remains visible after Cancel, and clears on the next Run or Reset. The adapter still returns a final result. Output from a completed, cancelled or disposed run is ignored.

For editable JavaScript, import `createJavaScriptAdapter` from `dist/src/adapters/javascript.js`. The [integration guide](docs/JAVASCRIPT-INTEGRATION.md) covers mounted controls, programmatic runs and approved runner origins.

## Start a run programmatically

In a browser host, import `RunController` from the compiled `dist/src/runner.js`. Give it an adapter and a state callback. The host can start runs from a keyboard shortcut, another event or application code.

```js
const controller = new RunController(adapter, state => {
  if (state.status === "succeeded") renderResult(state.result);
  if (state.status === "failed") showError(state.message);
});

await controller.start(() => ({ pattern: "[0-9]+", text: "Room 42", mode: "first" }));
```

Handle `cancel()` and `dispose()` from the host lifecycle. The [complete Regex example](demo/programmatic.ts) shows imports, the worker URL and state handling. The Regex adapter still needs browser worker support and static runtime assets. For trusted C# console snippets outside the browser, call the [local runner CLI](prototype/csharp/README.md) with a C# source file and an optional input file.

## C# Regex preview

Build the pane with Node.js 24 and the local Regex runtime with the .NET 10 SDK and WebAssembly workload:

```sh
npm ci
npm test
dotnet workload install wasm-tools
bash tools-build-runtime.sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/demo/regex.html>. Select **First match** or **Find all** to inspect highlighted text and captures. The first run downloads a .NET WebAssembly bundle. The adapter keeps a healthy worker for repeat runs and replaces it after cancellation or timeout. Each PR's CI uploads a preview artifact containing the compiled pane, demo and runtime assets. Serve the artifact root over HTTP to inspect it.

[Embed the versioned Regex bundle](docs/INTEGRATION.md) · [Changelog](CHANGELOG.md) · [Release procedure](docs/operations/RELEASE.md)
