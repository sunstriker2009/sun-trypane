#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
site_dir=${1:?Pass staged site directory}
output="$site_dir/previews/csharp"
mkdir -p "$output/dist/prototype/browser-csharp/runner-host" "$output/dist/src/adapters"
cp "$repo_root/prototype/browser-csharp/runner-host/editable-preview.html" "$output/index.html"
cp "$repo_root/demo/demo.css" "$output/"
cp "$repo_root/dist/src/"{pane.js,runner.js} "$output/dist/src/"
cp "$repo_root/dist/src/adapters/csharp.js" "$output/dist/src/adapters/"
cp "$repo_root/dist/prototype/browser-csharp/runner-host/hosted-editor.js" "$output/dist/prototype/browser-csharp/runner-host/"
node --input-type=module - "$output/index.html" <<'JS'
import {readFile,writeFile} from 'node:fs/promises';
const file=process.argv[2];let html=await readFile(file,'utf8');
html=html.replace('__TRYPANE_RUNNER_FRAME_URL__','https://trypane-csharp-runner.right-candy-6176.chatgpt.site/frame')
 .replace('dist/demo/editable-preview.js','dist/prototype/browser-csharp/runner-host/hosted-editor.js')
 .replaceAll('Editable C# rehearsal','C# script runner').replace('TryPane editable C# rehearsal','TryPane C# script runner');
html=html.replace('<div id="try-it"></div>', '<p>Browser trial: 8,192 source units, 4,096 input units and 4,096 output units per stream. Run loads the compiler; Cancel stops the active worker. Packages and interactive input are unavailable.</p><div id="try-it"></div>');
await writeFile(file,html);
JS
