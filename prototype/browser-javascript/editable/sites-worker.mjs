// Package the reviewed candidate as a dependency-free Sites Worker.
// The server only serves immutable runtime bytes; guest programs stay in the browser.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const [candidate, output] = process.argv.slice(2);
if (!candidate || !output) throw new Error('Usage: sites-worker.mjs candidate-directory output-module');
const origin = 'https://sunstriker2009.github.io';
const assets = {};
const hashes = {};
for (const file of await readdir(resolve(candidate, 'runner'))) {
  let body = await readFile(resolve(candidate, 'runner', file));
  if (file === 'frame.html') body = Buffer.from(body.toString().replace('__APP_ORIGIN__', origin).replace('Fixed JS Runner', 'TryPane JavaScript Runner'));
  hashes[file] = createHash('sha256').update(body).digest('hex');
  assets['/' + file] = { body: body.toString('base64'), type: file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.mjs') ? 'text/javascript; charset=utf-8' : file.endsWith('.json') ? 'application/json' : 'text/plain; charset=utf-8' };
}
const sourceCommit = (await readFile(resolve(candidate, 'SOURCE-COMMIT.txt'), 'utf8')).trim();
assets['/version.json'] = { body: Buffer.from(JSON.stringify({ sourceCommit, assets: hashes }, null, 2) + '\n').toString('base64'), type: 'application/json' };
assets['/'] = { body: Buffer.from('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>TryPane JavaScript Runner</title><h1>TryPane JavaScript Runner</h1><p>This origin serves runtime files. Programs execute in your browser.</p><p><a href="https://sunstriker2009.github.io/sun-trypane/previews/javascript/">Open the TryPane editor</a></p>').toString('base64'), type: 'text/html; charset=utf-8' };
await writeFile(output, `// Generated from sun-trypane ${sourceCommit}. See /version.json for SHA-256 hashes.\nconst assets = ${JSON.stringify(assets)};\n` + String.raw`
export default {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    const worker = path === '/worker.mjs';
    const headers = {
      'Cache-Control': 'no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'" + (worker ? " 'wasm-unsafe-eval'" : '') + "; connect-src " + (worker ? "'self'" : "'none'") + "; worker-src " + (worker ? "'none'" : "'self'") + "; frame-ancestors https://sunstriker2009.github.io; base-uri 'none'; form-action 'none'",
    };
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    const asset = Object.hasOwn(assets, path) ? assets[path] : undefined;
    if (!asset) return new Response(request.method === 'HEAD' ? null : 'Not found', { status: 404, headers });
    headers['Content-Type'] = asset.type;
    const body = request.method === 'HEAD' ? null : Uint8Array.from(atob(asset.body), c => c.charCodeAt(0));
    return new Response(body, { headers });
  },
};
`);
