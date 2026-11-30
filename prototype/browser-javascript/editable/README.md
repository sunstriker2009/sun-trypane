# Editable JavaScript rehearsal and hosting candidate

This follows the reviewed fixed execution proof. User source runs **inside QuickJS WebAssembly 0.32.0**, not through native worker eval. The wrapper remains in a disposable worker on a separate runner origin; the guest receives only `console.log`, `console.error`, `readLine` and `readAll`. The wrapper's postMessage, fetch, DOM and Node APIs are not passed into the VM.

The host is the TryPane synchronous script editor. Source is limited to 8 KiB UTF-8 and preset input to 4 KiB. `readLine()` consumes a line, strips a trailing CR and returns null at EOF. `readAll()` consumes the remaining input. Output allows 16 KiB combined, 100 chunks and 512 UTF-16 code units per chunk, preserving code-point boundaries. Console formats strings, numbers, booleans, null and undefined; objects/functions/symbols/bigints use type placeholders. Use guest `JSON.stringify` or `String` explicitly when needed. At most 16 arguments are formatted per call. The host never recursively dumps guest objects or invokes object getters/toString for logging.

## Limits and supported scope

- QuickJS allocations: **16 MiB per runtime**, with a **64 KiB guest stack limit**. The allocation-failure test and a successful fresh VM verify enforcement. This is not a cap on WebAssembly linear memory, wrapper allocations or total browser/process memory.
- QuickJS execution interrupt: **2 seconds**, including guest error-description work. No reentrant guest function calls are made from console callbacks; regression tests cover output-limit catch loops.
- Independent frame: **15 seconds startup**, **5 seconds execution** beginning at worker readiness. Current shared host adapter: **15 seconds overall**, including frame loading and execution. The earliest applicable deadline wins. Cancel, timeout, result, failure and page close dispose the worker/frame/port; closing the worker frees its entire VM instance.
- One synchronous global script. ES module loading is disabled. No Node/npm modules, browser/network APIs, timers or asynchronous job execution are provided. Pending jobs cause an explicit unsupported-operation result rather than being drained. This is not a complete browser or Node compatibility environment.

Guest errors show bounded messages/stacks for `main.js`. Error descriptors are read through captured guest intrinsics, without invoking ordinary getters. Guest Proxy traps that execute while formatting remain under the interrupt and outer worker deadlines. A new context/runtime is disposed after each execution; each browser run also uses a new Wasm module/worker.

Engine allocation, interruption, malformed input/output and untrusted program behavior are tested, but this is not a claim of an audited sandbox or a full process-memory limit. Review the upstream engine and boundary before production hosting.

## Build and verify

Use Node.js 24, npm's committed lockfile and Playwright 1.56.1:

```sh
npm ci
npm test
node prototype/browser-javascript/editable/build.mjs
bash prototype/browser-javascript/editable/stage.sh dist/javascript-editable-candidate
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install chromium
node prototype/browser-javascript/editable/smoke.mjs
```

Use fresh stage directories. `dist/javascript-editable-candidate.tar.gz` contains separate `host/` and `runner/` trees, source commit, pinned runtime versions and upstream licenses. The browser suite extracts this exact archive before testing. The existing CI job retains it and the validation report in its preview artifact. The fixed proof remains a separate build/test with its original no-eval CSP; it does not include the editable engine.

The editable worker's CSP needs `script-src 'self' 'wasm-unsafe-eval'`, `connect-src 'self'` to fetch its pinned Wasm file, and `worker-src 'none'`. The **guest** has no fetch or Worker API, even though its trusted wrapper loads the Wasm asset. The frame uses `default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'none'; frame-ancestors APP_ORIGIN; base-uri 'none'; form-action 'none'`. The loopback browser fixture applies these policies to the exact staged files. No native `unsafe-eval` permission is needed for guest code.

## Deployment handoff

**Public runner deployed and hosted trial accepted by the owner.** Device-specific test reports and measurements remain unrecorded. The approved runner is `https://trypane-javascript-runner.right-candy-6176.chatgpt.site`, with the editor at [the JavaScript trial](https://sunstriker2009.github.io/sun-trypane/previews/javascript/). See [the hosted trial record](../../../docs/operations/JAVASCRIPT-HOSTED-TRIAL.md). For another deployment, approve an exact, separate, credential-free HTTPS runner origin and the permitted app origin. It must receive no app authentication cookies or private assets. Preserve both trees' paths. Replace `__RUNNER_FRAME__` in `host/index.html` with the runner's frame URL; replace `__APP_ORIGIN__` in `runner/frame.html` and its frame-ancestors response header with the exact app origin. Serve `.mjs`/`.js` as JavaScript and `.wasm` as `application/wasm`, with nosniff and the policies above. Deny write methods. Verify actual headers, asset URLs, cancellation/recovery, limits and phone/browser results after deployment.

Rollback removes the candidate host link and runner deployment together; the fixed proof, accepted Go demos and local Node runner remain independent. Keep the source commit and artifact together for restoration. Pages stages only the editable host via `stage-public.sh`; the fixed proof and runtime files remain excluded.

Sources: [QuickJS bindings and limits](https://github.com/justjake/quickjs-emscripten#runtime), [host API exposure](https://github.com/justjake/quickjs-emscripten#exposing-apis), and the installed 0.32.0 API types. Runtime packages are pinned to 0.32.0 and esbuild to 0.28.2. No runtime CDN is used.
