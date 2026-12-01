#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
export GOENV=off GOTOOLCHAIN=local GO111MODULE=off GOPROXY=off GOSUMDB=off CGO_ENABLED=0
output=${TRYPANE_GO_FEASIBILITY_ROOT:-dist/go-browser-feasibility}
mkdir -p "$output"
go version > "$output/sdk.txt"
GOOS=js GOARCH=wasm go build -trimpath -ldflags='-s -w' -o "$output/compile.wasm" cmd/compile
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" "$output/wasm_exec.js"
cp prototype/browser-go/execution/worker.js "$output/worker.js"
cp "$(go env GOROOT)/LICENSE" "$output/LICENSE.go"
