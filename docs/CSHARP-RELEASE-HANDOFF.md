# TryPane local C# release rehearsal

This is an unpublished rehearsal. Use the handoff artifact from one passing
**Standalone C# CsvHelper candidate** Actions run. It contains the TryPane npm
tarball, two separate C# runtime archives, this guide, and `SHA256SUMS`.
Do not mix artifacts from different runs.

The package-free profile is the default. CsvHelper 33.1.0 is an explicit
opt-in; no other NuGet dependencies can be requested. This is for trusted
local C# snippets, not a hosted execution service or arbitrary browser C#.
The rehearsal covers Linux x64 and Linux Docker containers. macOS, Windows,
phones, and other architectures have not been certified.

## Install and provision

In a new directory, unpack the handoff artifact. Use Bash, Node.js 24+ with
npm, tar, curl, sha256sum, and a running **local** Docker engine. No host .NET
SDK or Git checkout is required. Provisioning downloads the SDK image and,
for the opt-in profile, the hash-pinned NuGet dependency. Runs are offline.
The SDK base image uses a mutable tag; the consumer result records what was
actually tested. Use a trusted Actions run; the checksums are not signatures.

Save this block as `setup.sh` in the handoff directory. Run `bash setup.sh`
for the default. Run `bash setup.sh csvhelper` from the same directory only if
you want the opt-in profile.

```bash
set -euo pipefail
case "${1:-default}" in
  default) bundle=csharp-local ;;
  csvhelper) bundle=csharp-local-csvhelper ;;
  *) echo 'Usage: bash setup.sh [default|csvhelper]' >&2; exit 1 ;;
esac
sha256sum -c SHA256SUMS
if [[ ! -e package.json ]]; then
  printf '%s\n' '{"type":"module","private":true}' > package.json
fi
npm install --offline --ignore-scripts --no-audit --no-fund ./trypane-*.tgz
runtime="runtime-$bundle"
mkdir -p "$runtime"
tar -xzf trypane-"$bundle"-runtime-*.tar.gz -C "$runtime"
node -p 'JSON.stringify({bundleId:process.argv[1],protocol:"trypane-local-result-v1",libraryVersion:require("./node_modules/trypane/package.json").version})' "$bundle" > expectations.json
./node_modules/.bin/trypane-runtime-manifest verify "$runtime" expectations.json
if [[ "$bundle" == csharp-local ]]; then
  docker build -t trypane-csharp-prototype:local-v2 "$runtime/prototype/csharp"
else
  bash "$runtime/prototype/csharp/csvhelper/build.sh"
fi
```

## Run a sample

Save this block as `example.mjs`. Run `node example.mjs` for the default
(expected output: `TryPane local C#`). If you provisioned CsvHelper, run
`node example.mjs csvhelper` (expected output: `CsvReader`).

```js
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { RunController } from 'trypane';
import { createCSharpLocalAdapter } from 'trypane/adapters/csharp-local';

const mode = process.argv[2] ?? 'default';
assert(['default', 'csvhelper'].includes(mode));
const csv = mode === 'csvhelper';
const runtime = new URL(csv ? './runtime-csharp-local-csvhelper/' : './runtime-csharp-local/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('runtime-manifest.json', runtime)));
const runnerPath = fileURLToPath(new URL(manifest.entry, runtime));
let state;
const controller = new RunController(createCSharpLocalAdapter({ runnerPath }), value => { state = value; });
try {
  await controller.start(() => ({
    language: 'csharp',
    source: csv
      ? '#:package CsvHelper@33.1.0\nusing CsvHelper;\nConsole.WriteLine(typeof(CsvReader).Name);'
      : 'Console.WriteLine("TryPane local C#");',
  }));
  assert.equal(state.status, 'succeeded', JSON.stringify(state));
  assert.equal(state.result.outcome, 'completed', state.result.stderr);
  process.stdout.write(state.result.stdout);
} finally {
  controller.dispose();
}
```
