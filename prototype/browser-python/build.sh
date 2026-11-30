#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
output=dist/browser-python
mkdir -p "$output"
bash prototype/browser-python/install-runtime.sh "$output"
cp prototype/browser-python/{regex-worker.mjs,regex.py} "$output/"
printf '{"pyodide":"314.0.8","cpython":"3.14.2","sourceCommit":"%s"}\n' "$(git rev-parse HEAD)" > "$output/VERSIONS.json"
