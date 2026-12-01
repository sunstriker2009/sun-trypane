import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
export async function createProofServers(root, editable = false) {
const hostHtml = await readFile(resolve(root, 'host/index.html'), 'utf8');
const frameHtml = await readFile(resolve(root, 'runner/frame.html'), 'utf8');
let frameUrl, appOrigin, networkRequests = 0, workerRequests = 0;
const runnerCookies = [];
const prefix = '/nested/proof/';
async function listen(host, handler, hostname = host) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, host, resolve); });
  return { server, origin: `http://${hostname}:${server.address().port}` };
}
const hostAssets = new Map([
  ['demo.css', 'text/css'], ['consumer.css', 'text/css'], ['consumer-config.json', 'application/json'],
  ['dist/prototype/browser-javascript/host.js', 'text/javascript'],
  ['dist/prototype/browser-javascript/editable/editor.js', 'text/javascript'],
  ['dist/prototype/browser-javascript/bridge.js', 'text/javascript'],
  ['dist/src/adapters/javascript.js', 'text/javascript'],
  ['dist/src/adapters/javascript-script.js', 'text/javascript'],
  ['dist/src/script.js', 'text/javascript'],
  ['dist/src/pane.js', 'text/javascript'], ['dist/src/runner.js', 'text/javascript'],
]);
const app = await listen('127.0.0.1', async (req, res) => {
  try {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.url === '/boundary-probe') { networkRequests++; res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end('marker'); return; }
    if (req.url === '/sibling') { res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Sibling</title>'); return; }
    if (req.method !== 'GET' || !req.url.startsWith(prefix)) { res.writeHead(404).end(); return; }
    const path = req.url.slice(prefix.length);
    if (!path) { res.writeHead(200, { 'Content-Type': 'text/html' }).end(hostHtml.replace('__RUNNER_FRAME__', frameUrl)); return; }
    if (!hostAssets.has(path)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': hostAssets.get(path) }).end(await readFile(resolve(root, 'host', path)));
  } catch { res.writeHead(500).end(); }
});
appOrigin = app.origin;
const runnerAssets = new Set(editable ? ['frame.html', 'frame.mjs', 'worker.mjs', 'quickjs.wasm'] : ['frame.html', 'frame.mjs', 'worker.mjs']);
const runner = await listen('127.0.0.1', async (req, res) => {
  try {
    runnerCookies.push(req.headers.cookie || '');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const path = req.url.startsWith(prefix) ? req.url.slice(prefix.length) : '';
    const worker = path === 'worker.mjs';
    if (worker) workerRequests++;
    res.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'self'${worker && editable ? " 'wasm-unsafe-eval'" : ''}; connect-src ${worker && editable ? "'self'" : "'none'"}; worker-src ${worker ? "'none'" : "'self'"}; frame-ancestors ${appOrigin}; base-uri 'none'; form-action 'none'`);
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    if (path === 'network-probe') { networkRequests++; res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end('marker'); return; }
    if (!runnerAssets.has(path)) { res.writeHead(404).end(); return; }
    const content = path === 'frame.html' ? frameHtml.replace('__APP_ORIGIN__', appOrigin) : await readFile(resolve(root, 'runner', path));
    res.writeHead(200, { 'Content-Type': path.endsWith('.html') ? 'text/html' : path.endsWith('.wasm') ? 'application/wasm' : 'text/javascript' }).end(content);
  } catch { res.writeHead(500).end(); }
}, 'localhost');
frameUrl = runner.origin + prefix + 'frame.html';
return { app, runner, frameUrl, prefix, networkRequests: () => networkRequests, workerRequests: () => workerRequests, runnerCookies, close: () => Promise.all([app, runner].map(({ server }) => new Promise(resolve => server.close(resolve)))) };
}
