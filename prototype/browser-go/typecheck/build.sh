#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
cd "$repo_root"
export GOENV=off GOTOOLCHAIN=local GO111MODULE=off GOPROXY=off GOSUMDB=off CGO_ENABLED=0
mkdir -p dist/browser-go-typecheck
go version > dist/browser-go-typecheck/sdk.txt
python3 prototype/browser-go/typecheck/prepare.py > dist/browser-go-typecheck/exports.json
go test prototype/browser-go/typecheck/check.go prototype/browser-go/typecheck/check_test.go
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o dist/browser-go-typecheck/typecheck.wasm \
  prototype/browser-go/typecheck/check.go prototype/browser-go/typecheck/main_wasm.go
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" dist/browser-go-typecheck/
