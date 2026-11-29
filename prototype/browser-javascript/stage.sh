#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$repo_root"
output=${1:?Pass a fresh proof directory}
mkdir "$output"
mkdir -p "$output/host/dist/prototype/browser-javascript" "$output/host/dist/src/adapters" "$output/runner"
cp prototype/browser-javascript/host.html "$output/host/index.html"
cp demo/demo.css "$output/host/"
cp dist/prototype/browser-javascript/{host.js,bridge.js} "$output/host/dist/prototype/browser-javascript/"
cp dist/src/{pane.js,runner.js} "$output/host/dist/src/"
cp dist/src/adapters/javascript.js "$output/host/dist/src/adapters/"
cp prototype/browser-javascript/{frame.html,frame.mjs,worker.mjs} "$output/runner/"
git rev-parse HEAD > "$output/SOURCE-COMMIT.txt"
