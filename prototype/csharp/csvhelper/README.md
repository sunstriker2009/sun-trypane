# Opt-in CsvHelper local profile

Provision the image with `bash prototype/csharp/csvhelper/build.sh` on a
machine with Docker, curl, and sha256sum. Provisioning downloads
CsvHelper 33.1.0, verifies its SHA-256, and restores the locked package into a
read-only image cache. The default package-free image and entry point are
unchanged.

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
