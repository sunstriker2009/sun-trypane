#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
output=dist/browser-pcre2
mkdir -p "$output"
bash prototype/browser-pcre2/install-runtime.sh "$output"
cp prototype/browser-pcre2/{regex-worker.mjs,operation.mjs} "$output/"
printf '{"package":"pcre2-wasm","version":"10.49.3","archiveSha256":"58f11ec03db3c0dacaef518c9ada186608b5a3819a19f6cdd598c0edda2238f6","sourceCommit":"%s"}\n' "$(git rev-parse HEAD)" > "$output/VERSIONS.json"
