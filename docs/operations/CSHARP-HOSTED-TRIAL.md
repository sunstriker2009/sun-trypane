# C# HTTPS execution trial

The C# library editor is staged at `https://sunstriker2009.github.io/sun-trypane/previews/csharp/`. It uses `mountTryPane` and `createCSharpScriptAdapter`, the same public API offered to package consumers. The separate public runtime is `https://trypane-csharp-runner.right-candy-6176.chatgpt.site`; programs compile and execute inside the visitor's disposable browser worker.

## Deployment provenance

The runtime was deployed November 30, 2026 from verified browser candidate artifact `15353889908`, produced by [C# browser CI](https://github.com/sunstriker2009/sun-trypane/actions/runs/46371186782). The approved repository implementation is `6e48e3418842fe0a971a9f036a9f3b539b9a0ff1`; the artifact manifest records CI merge source `9c45ca8ae1d8191df02609e74f0fe69de193b4f0`. Those identifiers describe different provenance stages.

Runtime hosting version 2 uses source `0efad2555b378597fe1d2e7a081454156a64971c`. Its read-only handler embeds verified assets, decompresses their stored representation before responding, substitutes the exact Pages origin into the frame template and preserves SDK/NuGet notices under `/runtime-notices/`. `/version.json` inventories SHA-256 hashes of decoded served bytes. `/runtime-manifest.json` retains the original candidate manifest; template substitution is a deployment overlay.

GET and HEAD are supported; writes return 405. Responses declare MIME types, `nosniff`, `no-store, no-transform`, restricted CSP and the exact Pages frame ancestor. Asset integrity is checked independently of HTTP transfer encoding. Deployment does not modify the execution engine or expose a server-side compiler. Hosts using the library elsewhere must provision their own compatible isolated origin and exact app-origin policy; this trial is configured for the Pages host.

## Verification and acceptance

The public runtime homepage renders in Chromium. Required candidate CI runs the staged library editor at its intended Pages origin against the real HTTPS runtime. After Pages deployment a separate job repeats the checks against the live editor. Reports retain browser version, candidate provenance, observed first-run latency and the verified behaviors: edited source/input, both streams, compiler and invocation errors, output bound, frame deadline, cancellation, worker/frame cleanup, fresh rerun and programmatic execution without a pane. Candidate CI failure blocks repository validation.

The [candidate HTTPS check](https://github.com/sunstriker2009/sun-trypane/actions/runs/46373728567) passed in Chromium 158.0.8127.36; [report artifact 15356015378](https://github.com/sunstriker2009/sun-trypane/actions/runs/46373728567/artifacts/15356015378) records all behaviors above. Its observed first result was 3.2 seconds with uncontrolled cache/network conditions. For live Pages publication evidence, consult the post-deployment `verify-hosted-csharp` job in the latest main CI run. A 390 × 844 Chromium viewport does not establish phone acceptance. On a phone, verify first Run, edited source/input, compiler errors, Cancel during execution and a successful rerun. Record browser/device, cache/network conditions and observed delays. No phone result or total-browser memory guarantee is inferred from CI.

See [C# runner limits](../CSHARP-RUNNER.md) for the 8,192/4,096 source/input units, per-stream output bound, startup/invocation/host deadlines, 256 MiB Wasm linear-memory limit and supported references. The trial adds no package restore, interactive stdin or multi-file projects. The npm candidate remains private and unlicensed pending release preparation.

## Rollback

Keep the verified candidate archive and notices. To withdraw the editor, remove its Pages listing and staging step through a reviewed PR. To replace or disable the runtime, use the hosting version history and repeat served-byte/header and HTTPS execution checks before claiming availability. Hosting version 1 had incorrect compressed response handling and is not a valid rollback target. Existing Regex and compilation-only demos do not use this runtime.
