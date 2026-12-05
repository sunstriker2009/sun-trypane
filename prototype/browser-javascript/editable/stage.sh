#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
cd "$repo_root"
output=${1:?Pass a fresh candidate directory}
mkdir "$output"
mkdir -p "$output/host/dist/prototype/browser-javascript/editable" "$output/host/dist/src/adapters" "$output/runner"
cp prototype/browser-javascript/editable/host.html "$output/host/index.html"
cp demo/demo.css "$output/host/"
cp dist/prototype/browser-javascript/bridge.js "$output/host/dist/prototype/browser-javascript/"
cp dist/prototype/browser-javascript/editable/editor.js "$output/host/dist/prototype/browser-javascript/editable/"
cp dist/src/{pane.js,runner.js,script.js} "$output/host/dist/src/"
cp dist/src/adapters/{javascript.js,javascript-script.js} "$output/host/dist/src/adapters/"
cp prototype/browser-javascript/frame.html "$output/runner/"
cp prototype/browser-javascript/editable/frame.mjs "$output/runner/"
cp dist/javascript-editable-runtime/* "$output/runner/"
cp LICENSE NOTICE.md "$output/host/"
cp LICENSE NOTICE.md "$output/runner/"
git rev-parse HEAD > "$output/SOURCE-COMMIT.txt"
cp prototype/browser-javascript/editable/README.md "$output/README.md"
tar -czf dist/javascript-editable-candidate.tar.gz -C "$output" .
