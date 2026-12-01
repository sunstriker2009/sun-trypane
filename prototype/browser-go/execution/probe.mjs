import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,stat,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
const root=resolve(process.env.TRYPANE_GO_FEASIBILITY_ROOT||'dist/go-browser-feasibility');
const prefix='/nested/go-compiler/';let bytesServed=0;
const server=createServer(async(req,res)=>{
 const file=req.url.startsWith(prefix)?req.url.slice(prefix.length):'';
 if(req.method!=='GET'||!['','compile.wasm','worker.js','wasm_exec.js'].includes(file)){res.writeHead(404).end();return;}
 if(!file){res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Go compiler feasibility</title>');return;}
 try{const body=await readFile(resolve(root,file));bytesServed+=body.length;res.writeHead(200,{'Content-Type':file.endsWith('.wasm')?'application/wasm':'text/javascript','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(body);}catch{res.writeHead(404).end();}
});
await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
let browser;
try{
 browser=await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}});await page.goto(`http://127.0.0.1:${server.address().port}${prefix}`);
 const active=new Set();page.on('worker',w=>{active.add(w);w.on('close',()=>active.delete(w));});
 const execute=operation=>page.evaluate(operation=>new Promise((resolve,reject)=>{
  const worker=new Worker('./worker.js');const timer=setTimeout(()=>{worker.terminate();reject(Error('Compiler feasibility exceeded its 60-second host deadline.'));},60000);
  worker.onerror=e=>{clearTimeout(timer);worker.terminate();reject(Error(e.message||'Compiler worker failed.'));};
  worker.onmessage=({data})=>{clearTimeout(timer);worker.terminate();resolve(data);};worker.postMessage({operation});
 }),operation);
 const version=await execute('version');assert.equal(version.exitCode,0,JSON.stringify(version));assert.match(version.output,/compile version go1\.26\./);
 const compile=await execute('compile');assert.notEqual(compile.exitCode,0);assert(compile.blocked.some(x=>x.path.endsWith('main.go')),'The actual compiler tried to open submitted source.');
 assert.match(compile.output,/not implemented|not supported|ENOSYS/i,'Stock browser fs bridge reports the missing filesystem operation.');
 const recovered=await execute('version');assert.equal(recovered.exitCode,0);
 for(let i=0;i<100&&active.size;i++)await new Promise(r=>setTimeout(r,20));assert.equal(active.size,0);
 const wasm=await readFile(resolve(root,'compile.wasm')),sdk=(await readFile(resolve(root,'sdk.txt'),'utf8')).trim();
 const report={sdk,browser:await browser.version(),viewport:'390x844',compilerBytes:wasm.length,compilerGzipEstimateBytes:gzipSync(wasm).length,wasmExecBytes:(await stat(resolve(root,'wasm_exec.js'))).size,bytesServed,version,compile,recovered,
  conclusion:'Browser Go script execution is unsupported in this delivery. A real Go compiler boots, but the stock wasm_exec.js bridge cannot provide source/object filesystem I/O. A virtual compiler filesystem, full matching stdlib object archives, a linker and bounded guest execution are still required.',
  supportedPath:'Installed local Go adapter with independently provisioned Docker CLI.',
  limitations:['No user source was compiled or executed in the browser; the main.go open attempt is the blocker, not a successful compilation.','Timings cover a first and repeated fresh worker over uncompressed loopback, without controlled CPU/network/cache conditions.','Gzip is a local size estimate, not measured HTTP transfer.','No total browser memory cap; probe is CI/local only and is not staged on Pages.']};
 await mkdir('dist',{recursive:true});await writeFile('dist/go-browser-feasibility-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
