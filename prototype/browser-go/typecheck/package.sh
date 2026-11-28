#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
cd "$repo_root"
output=$(mktemp -d "$repo_root/dist/go-typecheck-preview.XXXXXX")
trap 'rm -rf -- "$output"' EXIT
mkdir -p "$output/demo" "$output/dist/src" "$output/dist/prototype/browser-go/typecheck" \
  "$output/dist/browser-go-typecheck" "$output/prototype/browser-go/typecheck"
cp prototype/browser-go/typecheck/candidate.html "$output/index.html"
cp demo/demo.css "$output/demo/"
cp dist/src/{pane.js,runner.js} "$output/dist/src/"
cp dist/prototype/browser-go/typecheck/{adapter.js,editor.js} "$output/dist/prototype/browser-go/typecheck/"
cp dist/browser-go-typecheck/{typecheck.wasm,wasm_exec.js,sdk.txt} "$output/dist/browser-go-typecheck/"
cp prototype/browser-go/typecheck/worker.mjs "$output/prototype/browser-go/typecheck/"
git rev-parse HEAD > "$output/SOURCE-COMMIT.txt"
tar -czf dist/go-typecheck-preview.tar.gz -C "$output" .
