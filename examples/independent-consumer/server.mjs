// Loopback-only example for trusted local snippets. Never publish this server.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createPythonLocalAdapter } from 'sun-trypane/adapters/python-local';
import { createCSharpLocalAdapter } from 'sun-trypane/adapters/csharp-local';
import { createGoLocalAdapter } from 'sun-trypane/adapters/go-local';
const configured = JSON.parse(await readFile(process.argv[2], 'utf8'));
const factories = { python: createPythonLocalAdapter, csharp: createCSharpLocalAdapter, go: createGoLocalAdapter };
const adapters = new Map(Object.entries(configured).map(([id, value]) => [id, factories[value.language]({ runnerPath: value.runnerPath })]));
const files = new Map([['/', ['index.html', 'text/html']], ['/consumer.js', ['consumer.js', 'text/javascript']], ['/consumer.css', ['consumer.css', 'text/css']], ['/consumer-config.json', ['consumer-config.json', 'application/json']]]);
let active;
const server = createServer({ requestTimeout: 10000, headersTimeout: 5000 }, async (request, response) => {
  const origin = `http://127.0.0.1:${server.address().port}`;
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  const fail = (status, message) => response.writeHead(status).end(message);
  if (request.headers.host !== new URL(origin).host) return fail(403, 'Use loopback.');
  if (request.method === 'POST' && request.url === '/run') {
    if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') return fail(403, 'Use the local editor.');
    if (active) return fail(409, 'Previous runner is stopping.');
    const length = Number(request.headers['content-length']);
    if (request.headers['transfer-encoding'] || !Number.isInteger(length) || length < 0 || length > 400000) return fail(413, 'Bounded JSON body required.');
    const abort = new AbortController(); active = abort;
    const cancel = () => abort.abort(); response.once('close', cancel);
    try {
      let bytes = 0; const chunks = [];
      for await (const chunk of request) { bytes += chunk.length; if (bytes > 400000) return fail(413, 'Request too large.'); chunks.push(chunk); }
      let input;
      try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
      catch { return fail(400, 'Invalid JSON.'); }
      if (response.destroyed) return;
      response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' }); response.flushHeaders();
      const send = value => { if (!response.destroyed) response.write(JSON.stringify(value) + '\n'); };
      const adapter = adapters.get(input?.runnerId);
      if (!adapter) { send({kind:'result', result:{outcome:'unsupported',stdout:'',stderr:'',exitCode:null,truncated:false,diagnostics:[]}}); return; }
      const result = await adapter.run(input.request, { id: 1, signal: abort.signal, emit: output => send({ kind: 'output', output }) });
      send({ kind: 'result', result });
    } catch { if (!response.destroyed) response.destroy(); }
    finally { response.off('close', cancel); active = undefined; if (!response.destroyed) response.end(); }
    return;
  }
  const file = request.method === 'GET' && files.get(request.url);
  if (!file) return fail(404, 'Not found.');
  try { response.writeHead(200, { 'Content-Type': file[1] }).end(await readFile(new URL(`./public/${file[0]}`, import.meta.url))); }
  catch { response.destroy(); }
});
server.listen(Number(process.argv[3] ?? 0), '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { active?.abort(); server.close(); server.closeAllConnections(); });
