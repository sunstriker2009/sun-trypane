# Independent script consumer

This fixture demonstrates a consumer that uses only installed `sun-trypane` exports. It supports configured browser adapters or a loopback Node server for local C#, Python and Go. Runtime binaries stay outside the npm archive. See [acceptance evidence and scope](../../docs/CONSUMER-ACCEPTANCE.md).

To try the local app, copy `consumer.ts`, `index.html` and `server.mjs` into an empty directory outside this checkout. Install the retained candidate tarball with `npm install --ignore-scripts /absolute/path/sun-trypane-0.2.0-dev.0.tgz`. Set `"type": "module"` in the new app's package.json. Install build tools with `npm install --save-dev esbuild@0.28.2 typescript@5.9.3`, then type-check and bundle:

```sh
npx tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --lib ES2022,DOM consumer.ts
mkdir -p public
npx esbuild consumer.ts --bundle --format=esm --platform=browser --target=es2022 --outfile=public/consumer.js
node --input-type=module -e "import {readFileSync,writeFileSync} from 'node:fs';writeFileSync('public/index.html',readFileSync('index.html','utf8').replace('__CONSUMER_SCRIPT__','consumer.js'))"
```

Esbuild emits `public/consumer.css` from the public optional stylesheet import. Copy `consumer-config.example.json` from this fixture to `public/consumer-config.json`. Its local Go example sums the JSON preset input. Provision the matching independently verified Go runtime archive and pinned Docker image using the [Go guide](../../docs/GO-RUNNER.md). Create a trusted `cli-config.json` outside `public/`:

```json
{
  "go-local": {
    "language": "go",
    "runnerPath": "/absolute/path/to/verified-runtime/go/run.mjs"
  }
}
```

Start `node server.mjs /absolute/path/to/cli-config.json` and open the printed loopback URL. C# and Python use the same configuration shape with their language and CLI path. The browser receives runner IDs, source and endpoint configuration, never executable paths. This server is for trusted local snippets and must stay on loopback.

For browser adapters, serve the compiled app using your static host and configure `mode: "browser"`, the supported language and an explicit `frameUrl`. Remove the local `endpoint` field. Provision the corresponding runtime independently and configure its exact permitted application origin and documented MIME/CSP headers; the local example server's same-origin CSP is intentionally for local transport. For example:

```json
{
  "runners": [{
    "id": "javascript-browser", "language": "javascript", "mode": "browser",
    "frameUrl": "https://YOUR-RUNTIME-ORIGIN/nested/frame.html",
    "source": "console.log(JSON.parse(readAll()).reduce((a,b)=>a+b,0));",
    "stdin": "[10,12,20]"
  }]
}
```

The app gives API and pane separate adapters, captures edited input before loading and disposes controllers when the page is removed. Inspect `ScriptResult.outcome`: a controller's `succeeded` state means a result was returned, which may contain a script/compilation error. Switching runner selection resets the editor to that runner's configured sample; the proof switches after prior work is cleaned up.
