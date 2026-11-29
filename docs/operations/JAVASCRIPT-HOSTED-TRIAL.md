# JavaScript hosted trial

The user approved a public ChatGPT Sites runtime and connection to the Pages editor on 2026-11-28. Source code and preset input cross a private MessagePort into a disposable iframe/worker, then run in the browser's QuickJS VM. The Sites server serves public runtime bytes only; it has no source-execution endpoint, connectors or private assets.

| Item | Value |
| --- | --- |
| Editor | https://sunstriker2009.github.io/sun-trypane/previews/javascript/ |
| Runtime | https://trypane-javascript-runner.right-candy-6176.chatgpt.site/frame.html |
| Permitted parent | `https://sunstriker2009.github.io` |
| Runtime source | `b1ccb43ba065836c30fa941e451dd90a49012823` (#48) |
| Sites project | `appgprj_6b0b9cb5edb48191972596c147c4b5eb` |
| Sites source | `6086b1de81e5ed94dc3fe6c8ef43a8a5979a6256` |
| Sites version | `appgprj_6b0b9cb5edb48191972596c147c4b5eb~appgver_e2f7c71899508191892ca5839c457a66` |
| Deployment | `appgdep_6b0b9fe300a4819195eac6bf8deeaaa2` |

## Deployment evidence

Anonymous HTTPS requests returned the frame and bundled worker without a sign-in redirect. The deployed frame and worker preserve their distinct CSPs, `no-store, no-transform`, and `nosniff`. Initial hosted CI detected Cloudflare JavaScript Detection injection in HTML. The second deployment adds `no-transform` to prevent that platform transformation, per [Cloudflare documentation](https://developers.cloudflare.com/cache/concepts/cache-control/#javascript-detections); the strict CSP and exact asset-hash checks remain. The platform adds a Cloudflare `__cf_bm` bot-management cookie scoped to `chatgpt.site`. This is not a cookie-free host: it requires no application credentials and cannot receive the editor's `github.io` cookies. Wasm fetch explicitly omits credentials. No site bypass token is used by the editor or tests.

`sites-worker.mjs` generates a dependency-free Worker module from the exact staged candidate. It embeds the reviewed assets and a `/version.json` source/hash inventory; GET and HEAD are accepted, write methods return 405. MIME types and CSP are generated for each route. No static asset fallback is configured. The Sites checkout contains only generated public assets and hosting setup; this GitHub repository remains the source of runner behavior.

CI runs `hosted-smoke.mjs` against the actual deployed runtime. Before merge it fulfills the staged editor's files at the intended Pages origin while using live HTTPS for every runtime response. It checks headers, valid Wasm, write denial, UTF-8 streams, syntax failure, unavailable browser/Node APIs, allocation/CPU/output limits, cancellation, clean recovery and worker/frame disposal. Its report identifies whether the editor was staged or live and is retained with the preview artifact. After successful Pages deployment, a separate CI job runs the same suite against the live editor without route fulfillment and saves a distinct report. This complements the broader two-origin candidate suite, including unauthorized-ancestor and message-forgery tests. It does not constitute phone acceptance.

No managed Sites browser preview was available in this session. Local Worker validation covered the response paths, valid Wasm, CSP, missing routes and rejected writes. Actual browser results are tracked through CI and separately from deployment status.

## Owner acceptance

The owner accepted the hosted trial with “Looks good, wrap up” after deployment and live Chromium verification. This closes the current JavaScript runner delivery. No device/browser-specific report, cache/network conditions or quantitative phone memory measurements were supplied; do not infer separate Safari and Chrome test results.

For any later device-specific investigation, open the editor in iPhone Safari and Chrome. Run the default UTF-8 example, edit the source, try a syntax error, cancel an infinite loop and run successfully again. Record device/browser, cache/network conditions, first and repeat experience and any tab reload, termination or memory symptoms. The 16 MiB limit covers QuickJS allocations, not total Wasm/browser memory. Keep source and diagnostics out of reports unless deliberately sharing them. Detailed device-specific evidence remains unrecorded.

## Update and rollback

Build with the committed lockfile, run the candidate suite, stage a fresh candidate directory, then generate the Site's Worker using:

```sh
node prototype/browser-javascript/editable/sites-worker.mjs dist/javascript-editable-candidate /path/to/site/worker/index.js
```

Build/validate the Site, push its source and deploy the matching archive through Sites. Check anonymous responses, `/version.json`, headers and hosted browser results before updating this record. Keep the parent origin pinned and do not put runtime assets under Pages.

To disable the trial, remove the JavaScript staging and hosted-check steps/jobs from CI and deploy Pages, then unpublish the dedicated runner. To restore, deploy the recorded saved Sites version and the matching editor source. Other languages and the local Node runner remain independent.
