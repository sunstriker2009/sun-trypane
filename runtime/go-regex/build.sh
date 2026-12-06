#!/usr/bin/env bash
set -euo pipefail

output_dir=${1:?Pass the staged Go Regex directory}
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
go_root=$(GOTOOLCHAIN=local go env GOROOT)
mkdir -p "$output_dir"
GOTOOLCHAIN=local CGO_ENABLED=0 GOOS=js GOARCH=wasm \
  go build -trimpath -ldflags='-s -w' -o "$output_dir/regex.wasm" "$source_dir/operation.go" "$source_dir/main_wasm.go"
cp "$source_dir/regex-worker.mjs" "$go_root/lib/wasm/wasm_exec.js" "$go_root/LICENSE" "$output_dir/"
