import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
export async function pythonProofServers(hostRoot, runtimeRoot) {
  const frameScriptIntegrity='sha256-'+createHash('sha256').update(await readFile(resolve(runtimeRoot,'frame.mjs'))).digest('base64');
  let appOrigin, network=0;const assetCookies=[];const prefix='/nested/python/';
  const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.zip':'application/zip','.json':'application/json','.txt':'text/plain'};
  const listen=async(handler,hostname)=>{const server=createServer(handler);await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});return {server,origin:`http://${hostname}:${server.address().port}`};};
  const runner=await listen(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cache-Control','no-store, no-transform');
    assetCookies.push({url:req.url,cookie:req.headers.cookie??''});
    const file=req.url.startsWith(prefix)?req.url.slice(prefix.length):'';
    if(req.method!=='GET'){res.writeHead(405).end();return;}
    if(file==='network-probe'){network++;res.end('canary');return;}
    if(!['frame.html','frame.mjs','worker.mjs','python.wasm','python_stdlib.zip','pyodide-lock.json','VERSIONS.json','LICENSE.pyodide','LICENSE.cpython'].includes(file)){res.writeHead(404).end();return;}
    // Blob worker inherits the opaque frame's policy; no runtime network is needed.
    res.setHeader('Content-Security-Policy',`default-src 'none'; sandbox allow-scripts; script-src '${frameScriptIntegrity}' blob: 'wasm-unsafe-eval'; connect-src 'none'; worker-src blob:; frame-ancestors ${appOrigin}; base-uri 'none'; form-action 'none'`);
    try{let body=await readFile(resolve(runtimeRoot,file));if(file==='frame.html')body=Buffer.from(body.toString().replace('__APP_ORIGIN__',appOrigin));res.setHeader('Content-Type',mime[file.slice(file.lastIndexOf('.'))]||'text/plain');res.end(body);}catch{res.writeHead(404).end();}
  },'localhost');
  const app=await listen(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    if(req.url==='/boundary-probe'){network++;res.end('canary');return;}
    if(req.method!=='GET'||!req.url.startsWith(prefix)){res.writeHead(404).end();return;}
    const file=req.url.slice(prefix.length)||'index.html';
    if(!['index.html','consumer.js','consumer.css','consumer-config.json'].includes(file)){res.writeHead(404).end();return;}
    try{let body=await readFile(resolve(hostRoot,file));if(file==='index.html')body=Buffer.from(body.toString().replace('__RUNNER_FRAME__',runner.origin+prefix+'frame.html'));res.setHeader('Content-Type',mime[file.slice(file.lastIndexOf('.'))]);res.end(body);}catch{res.writeHead(404).end();}
  },'127.0.0.1');appOrigin=app.origin;
  return {app,runner,prefix,frameUrl:runner.origin+prefix+'frame.html',networkRequests:()=>network,assetCookies,close:()=>Promise.all([app,runner].map(({server})=>new Promise(r=>server.close(r))))};
}
