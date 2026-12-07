# Standalone local C# CsvHelper candidate

The opt-in CsvHelper runtime is a separate archive for trusted local C# snippets.
It pairs with the TryPane npm tarball from the same **Standalone C# CsvHelper
candidate** Actions run. No TryPane checkout or host .NET SDK is needed.
The package-free runtime, adapter API, and browser capabilities are unchanged.

## Install and verify

Use Node.js 24+ with npm, Bash, tar, curl, a SHA-256 utility, and a local Docker engine in
Linux-container mode. Download the candidate artifacts and work from a new directory
containing the npm tarball, runtime archive, and `SHA256SUMS` from a passing run. On Linux use
`sha256sum -c SHA256SUMS`; on macOS use `shasum -a 256 -c SHA256SUMS`.
Stop if either the archive checksum or runtime manifest verification fails.

```sh
printf '%s\n' '{"type":"module","private":true}' > package.json
npm install --offline --ignore-scripts --no-audit --no-fund ./trypane-*.tgz
mkdir runtime
tar -xzf trypane-csharp-local-csvhelper-runtime-*.tar.gz -C runtime
node -p 'JSON.stringify({bundleId:"csharp-local-csvhelper", protocol:"trypane-local-result-v1", libraryVersion:require("./node_modules/trypane/package.json").version})' > expectations.json
./node_modules/.bin/trypane-runtime-manifest verify runtime expectations.json
bash runtime/prototype/csharp/csvhelper/build.sh
```

Use only archives from a trusted Actions run. The checksums detect changes relative
to that run; they are not signatures. The archive does not contain an SDK image or
NuGet package. Provisioning needs network access to obtain the SDK base image and
the hash-pinned CsvHelper 33.1.0 package. Runs use the resulting image offline.
The SDK image tag is not an immutable digest; CI records the tested SDK and image ID.

## Select the profile in an app

Save this as `example.mjs` next to the `runtime` directory, then run `node example.mjs`.

```js
import { fileURLToPath } from 'node:url';
import { RunController } from 'trypane';
import { createCSharpLocalAdapter } from 'trypane/adapters/csharp-local';

const runnerPath = fileURLToPath(new URL('./runtime/prototype/csharp/csvhelper/run.mjs', import.meta.url));
const runner = new RunController(createCSharpLocalAdapter({ runnerPath }), state => {
  if (state.status !== 'succeeded') return;
  if (state.result.outcome === 'completed') console.log(state.result.stdout.trimEnd());
  else {
    console.error(state.result.stderr || state.result.outcome);
    process.exitCode = 1;
  }
});
try {
  await runner.start(() => ({
    language: 'csharp',
    source: '#:package CsvHelper@33.1.0\nusing CsvHelper;\nConsole.WriteLine(typeof(CsvReader).Name);',
  }));
} finally {
  runner.dispose();
}
```

Expected output: `CsvReader`. The runner path is trusted host configuration.
No guest-selected packages or versions, hosted endpoint, or npm publication are
part of this candidate. The clean consumer check runs on Linux CI, not on macOS
or Windows.
