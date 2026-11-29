# JavaScript fixed browser execution proof

This is the runner playbook's next step after the [local Node.js runner](../javascript/README.md): prove **fixed execution on a separate browser origin** before connecting an editable host. The host is a TryPane test page with a case selector and preset input. No source editor, eval, dynamic Function, Node API, public Pages route or deployment is included.

## Run the proof

Use Node.js 24 and the repository's Playwright 1.56.1 dependency:

```sh
npm ci
npm test
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install chromium
bash prototype/browser-javascript/stage.sh dist/javascript-proof
node prototype/browser-javascript/smoke.mjs
```

Use a fresh output directory for staging, or pass another fresh directory to `stage.sh` and set `TRYPANE_JS_PROOF_ROOT` for the test. Set `TRYPANE_CHROME_PATH` to an existing Chromium executable if needed. Staging copies only the host, runner frame, worker and compiled TryPane dependencies and records the source commit. The smoke test serves these exact files under nested paths using temporary loopback servers. It closes both servers and the browser on completion.

The app uses `127.0.0.1`; the runner uses `localhost` on a different port, with both servers bound to loopback. Different hostnames ensure the test app's host-only cookie cannot be sent to the runner, in addition to establishing different origins. Each frame response pins `frame-ancestors` to the actual app origin. The frame also checks `event.source === parent`, the exact event origin, the protocol name and exactly one transferred MessagePort. Its listener is removed after the first accepted connection. Each run gets a new frame, worker and private port.

This is a CI HTTP proof fixture, not a production server or a credential-free HTTPS hosting candidate. No result from the existing C# hosting bridge is used as evidence for this runner.

## Fixed cases and bounds

| Case | Expected result |
| --- | --- |
| Console | Echo bounded UTF-8 preset input to stdout, emit separate stderr, return fixture exit code 7. |
| Error | Throw a fixed JavaScript Error and return exit code 1 with bounded stderr. |
| Deadline | Enter an infinite worker loop; the frame terminates it after 250 ms and reports timeout. |
| Cancel | Emit Running and enter an infinite loop; host Cancel ends it, retains input and permits a fresh run. |
| Output | Emit non-ASCII output beyond the budget; stop with code 125 and a truncation marker. |
| Boundary | Prove worker DOM is unavailable, the runner origin differs, fetch is blocked for both app and runner targets, and nested worker creation is blocked. |

Only the named cases and up to **4 KiB of UTF-8 input** are accepted. Unknown cases, oversized input and extra fields such as `source` are rejected by the frame independently of the host. The functions are precompiled JavaScript operations; fixture exit codes are structured results, not Node process exit statuses. Preset text is data, not an executable script or interactive stdin stream.

Output is capped at **16 KiB UTF-8 combined**, **100 chunks**, and **512 UTF-16 code units per chunk**. Truncation preserves code-point boundaries. The frame and host independently bound incoming output, and the host validates the final structured result before rendering it as text. TryPane's own display bounds still apply.

The frame allows **5 seconds for startup** and **5 seconds for ordinary execution**, with the fixed 250 ms deadline case above. Its execution clock starts when the worker is ready, outside the worker so an infinite loop cannot stop the clock. The host also has a **15-second overall watchdog** starting before frame attachment. Completion, failure, cancel, timeout and page close remove the worker/frame and close the port. Late port/window messages cannot settle a newer run.

The worker response's CSP uses `connect-src 'none'` and `worker-src 'none'`; its static code loads from the runner origin. The frame document permits only its own static script and worker, and prohibits connections. No unsafe-eval permission is used. The app and runner have separate DOM/storage origins. The test runner origin serves only public fixture files and receives no app cookie.

There is **no hard JavaScript heap or total browser memory cap**. Native browser engine memory and process isolation are not established by these checks. The tested files contain only fixed operations; these results do not demonstrate safe execution of arbitrary user-authored JavaScript.

## Validation evidence and next step

The Chromium suite verifies actual frame-ancestor rejection of an unauthorized embedding origin, response MIME/CSP headers, write rejection, absence of app cookies, blocked network requests never reaching either server, and no forbidden nested-worker script fetch. It tests a same-origin sibling with the wrong event source, forged window results during an active private-port run, the frame input/source gate, UTF-8 output limits, deadlines, cancel-and-rerun, observed worker close events, page-close cleanup and a 390 px layout.

`dist/javascript-proof/measurements.json` records the exact staged source commit, browser version, first/repeat timings, fixture origins, checks and limitations. Local timings include UI automation and loopback loading, not phone or production network performance. The existing required CI job stages and verifies this proof after its standard browser checks and retains it in the existing preview artifact. It adds no workflow, public demo or Docker validation run.

After this proof is reviewed, the next milestone is a **separate editable JavaScript rehearsal**. Choose the execution engine and supported APIs, explicitly review dynamic code loading, strengthen the message/result boundary for user-controlled worker code, and define memory/capability expectations before adding an editor. Then package and verify separate host/runner bundles and obtain approval for an actual credential-free HTTPS origin before connecting a hosted editable page. Browser/phone acceptance and deployment remain pending.
