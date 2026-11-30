#!/usr/bin/env bash
set -euo pipefail

repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
site_dir=${1:?Pass a fresh output directory for the demo site}
compiler_dir=${2:?Pass the browser compiler publish directory}
mkdir -- "$site_dir"
mkdir -p -- "$site_dir/demo" "$site_dir/dist/demo" "$site_dir/dist/src/adapters" "$site_dir/dist/runtime" "$site_dir/dist/compiler"
cp -- "$repo_root/site/index.html" "$site_dir/"
cp -- "$repo_root/demo/"{regex.html,python-regex.html,pcre2-regex.html,batch.html,csharp-check.html,programmatic.html,runner-bridge.html,go-json.html,go-check.html,go-worker.mjs,demo.css} "$site_dir/demo/"
cp -- "$repo_root/dist/demo/"{regex-main.js,python-regex.js,pcre2-regex.js,batch.js,csharp-check.js,programmatic.js,execution-probe.js,go-json.js,go-check.js,go-adapter.js} "$site_dir/dist/demo/"
cp -- "$repo_root/dist/src/"{pane.js,runner.js} "$site_dir/dist/src/"
cp -- "$repo_root/dist/src/adapters/regex.js" "$site_dir/dist/src/adapters/"
cp -R -- "$repo_root/dist/runtime/wwwroot" "$site_dir/dist/runtime/"
test -s "$site_dir/dist/runtime/wwwroot/_framework/dotnet.js"
test -s "$site_dir/dist/runtime/wwwroot/regex-worker.mjs"
cp -R -- "$compiler_dir/wwwroot" "$site_dir/dist/compiler/"
test -s "$site_dir/dist/compiler/wwwroot/_framework/dotnet.js"
test -s "$site_dir/dist/compiler/wwwroot/compiler-worker.mjs"
cp -R -- "$repo_root/dist/browser-go" "$site_dir/dist/"
test -s "$site_dir/dist/browser-go/json-compact.wasm"
test -s "$site_dir/dist/browser-go/source-check.wasm"
test -s "$site_dir/dist/browser-go/wasm_exec.js"
# Opt-in type-checking trial; the existing demos do not load this runtime.
mkdir -p "$site_dir/previews/go-types"
tar -xzf "$repo_root/dist/go-typecheck-preview.tar.gz" -C "$site_dir/previews/go-types"
test -s "$site_dir/previews/go-types/index.html"

cp -R -- "$repo_root/dist/browser-python" "$site_dir/dist/"
test -s "$site_dir/dist/browser-python/_python/314.0.8/pyodide.asm.wasm"

cp -R -- "$repo_root/dist/browser-pcre2" "$site_dir/dist/"
test -s "$site_dir/dist/browser-pcre2/_pcre2/10.49.3/dist/pcre2.js"

# Public editor uses the shared C# adapter and a separately deployed runtime.
bash "$repo_root/prototype/browser-csharp/runner-host/stage-public.sh" "$site_dir"
