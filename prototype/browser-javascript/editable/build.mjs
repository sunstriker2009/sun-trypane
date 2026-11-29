import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';

const output = 'dist/javascript-editable-runtime';
await mkdir(output, { recursive: true });
await build({
  entryPoints: ['prototype/browser-javascript/editable/worker.entry.mjs'],
  outfile: output + '/worker.mjs', bundle: true, platform: 'browser', format: 'esm', target: 'es2022', minify: true,
});
await copyFile(fileURLToPath(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')), output + '/quickjs.wasm');
await copyFile('node_modules/quickjs-emscripten-core/LICENSE', output + '/QUICKJS-CORE-LICENSE.txt');
await copyFile('node_modules/@jitl/quickjs-wasmfile-release-sync/LICENSE', output + '/QUICKJS-WASM-LICENSE.txt');
await writeFile(output + '/VERSIONS.json', JSON.stringify({ core: '0.32.0', wasm: '0.32.0', bundler: '0.28.2', vmMemoryBytes: 16777216, vmStackBytes: 65536 }, null, 2) + '\n');
