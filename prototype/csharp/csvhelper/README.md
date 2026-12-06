# Opt-in CsvHelper local profile

## Set up and verify from a Git checkout

From the TryPane checkout, run:

```sh
bash prototype/csharp/csvhelper/check-desktop.sh
```

Use Bash, Git, Node.js 24+ with npm, curl, `sha256sum` or `shasum`,
and a running **local** Docker engine in Linux-container mode. You don't
need to install .NET on the host. First setup needs internet access to
fetch build tools, SDK base images, and the pinned CsvHelper package.
Use a clean checkout: the command runs `npm ci`, builds both local images,
and runs the 16 committed examples through an installed copy of TryPane.
It needs no CodeFolio checkout, manual paths, or listener. Compilation and
execution inside the containers remain offline. GitHub Actions exercises
this same command on Linux; macOS Docker Desktop and Windows WSL have not
been verified by that check.

A successful run reports **16/16** for the opt-in CsvHelper profile and
**13/16** plus three expected dependency rejections for the package-free
profile. The JSON report is at `dist/audit/codefolio-csharp-local.json`.
The audit also checks stdin, stderr, cancellation and recovery, and
rejection of unapproved dependencies.

To build only the opt-in image, use
`bash prototype/csharp/csvhelper/build.sh`. It verifies the SHA-256 of
CsvHelper 33.1.0 before building and restores the locked package into a
read-only image cache. The package-free image remains the default.

Configure the existing `createCSharpLocalAdapter` with the trusted absolute
path to `prototype/csharp/csvhelper/run.mjs` to select this profile. The
profile does not accept package names or versions from a request. It accepts
the exact optional first-line `#:package CsvHelper@33.1.0` marker used by
CodeFolio, strips it while preserving line numbers, and rejects other
leading file directives. Restore uses the preinstalled cache with no package
sources, and the existing container runner keeps compilation and execution
offline with a read-only image and the unchanged resource limits.

This is for trusted local snippets. It is not a hosted endpoint, automatic
package restore, a public execution sandbox guarantee, or a CodeFolio UI
change. See the packaged third-party notice for CsvHelper licensing.
