#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)
site_dir=${1:?Pass the staged Pages directory}
mkdir -p "$site_dir/previews/javascript"
cp -R "$repo_root/dist/javascript-editable-candidate/host/." "$site_dir/previews/javascript/"
node --input-type=module - "$site_dir/previews/javascript/index.html" <<'JS'
import { readFile, writeFile } from 'node:fs/promises';
const file = process.argv[2];
const html = await readFile(file, 'utf8');
if (!html.includes('__RUNNER_FRAME__')) throw new Error('Missing runner placeholder');
await writeFile(file, html.replace('__RUNNER_FRAME__', 'https://trypane-javascript-runner.right-candy-6176.chatgpt.site/frame.html'));
JS
