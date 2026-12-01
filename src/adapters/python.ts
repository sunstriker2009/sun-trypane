import type { ScriptAdapter, ScriptRequest, ScriptResult, RunnerCapabilities } from '../script.js';

export const pythonBrowserCapabilities: RunnerCapabilities = {
  kind:'script',language:'python',runtime:'Pyodide 314.0.8 / CPython 3.14.2 isolated candidate',environment:'browser',singleFile:true,presetStdin:true,
  api:['single Python file','bundled standard library','preset UTF-8 stdin/EOF','stdout/stderr','Pyodide JS FFI within an opaque worker'],
  limits:[
    {resource:'source',value:8192,unit:'utf8-bytes',scope:'source'},
    {resource:'stdin',value:4096,unit:'utf8-bytes',scope:'preset input'},
    {resource:'output',value:16384,unit:'utf8-bytes',scope:'combined stdout/stderr; also at most 100 chunks'},
    {resource:'execution',value:2000,unit:'milliseconds',scope:'external frame deadline after compilation; startup/compilation has a separate 45-second deadline'},
    {resource:'request',value:60000,unit:'milliseconds',scope:'host overall deadline including runtime asset loading'},
    {resource:'memory',value:268435456,unit:'bytes',scope:'Python Wasm linear memory only; JS/other Wasm allocations and total browser memory are not capped'},
  ],
  limitations:['Browser rehearsal candidate, not hosted/device acceptance.','No external packages, network, persistent browser storage or nested worker constructors.',
    'Bundled standard-library availability differs from desktop CPython.','FFI is not removed; guest code can inspect/mutate its own worker realm and terminate it.'],
};
const failure=(outcome:ScriptResult['outcome'],message:string):ScriptResult=>({outcome,stdout:'',stderr:'',exitCode:null,truncated:false,diagnostics:[{severity:'error',phase:'unknown',message}]});
function validResult(value: unknown): value is ScriptResult {
  if(!value||typeof value!=='object')return false;
  const v=value as ScriptResult;
  return ['completed','script-error','compilation-error','timed-out','limit-exceeded','runner-error'].includes(v.outcome)&&
    typeof v.stdout==='string'&&typeof v.stderr==='string'&&new TextEncoder().encode(v.stdout+v.stderr).length<=16384&&
    (v.exitCode===null||Number.isInteger(v.exitCode)&&v.exitCode>=0&&v.exitCode<=255)&&typeof v.truncated==='boolean'&&
    Array.isArray(v.diagnostics)&&v.diagnostics.length<=5&&v.diagnostics.every(d=>d&&['error','warning','info'].includes(d.severity)&&['compilation','execution','unknown'].includes(d.phase)&&typeof d.message==='string'&&d.message.length<=2048);
}
export function createPythonScriptAdapter(frameUrl:URL):ScriptAdapter {
  if(frameUrl.origin===location.origin||frameUrl.username||frameUrl.password||frameUrl.search||frameUrl.hash||
    !(frameUrl.protocol==='https:'||frameUrl.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(frameUrl.hostname)))throw Error('Use a separate credential-free HTTPS Python runtime origin (HTTP loopback is allowed for rehearsals).');
  return {capabilities:pythonBrowserCapabilities,async load(){},
    async run(request:ScriptRequest,context){
      context.signal.throwIfAborted();
      if(request?.language!=='python')return failure('unsupported','This runner supports python only.');
      const encoder=new TextEncoder();
      if(typeof request.source!=='string'||encoder.encode(request.source).length>8192||request.stdin!==undefined&&(typeof request.stdin!=='string'||encoder.encode(request.stdin).length>4096))return failure('invalid-request','Use at most 8 KiB source and 4 KiB preset input UTF-8.');
      const abort=new AbortController();let expired=false;
      const cancel=()=>abort.abort(context.signal.reason);context.signal.addEventListener('abort',cancel,{once:true});
      const timer=setTimeout(()=>{expired=true;abort.abort();},60000);
      let frame:HTMLIFrameElement|undefined,port:MessagePort|undefined;
      try {
        async function asset(name:string,maximum:number,mime:string){
          const response=await fetch(new URL('./'+name,frameUrl),{credentials:'omit',signal:abort.signal,redirect:'error'});
          if(!response.ok||!response.headers.get('content-type')?.split(';')[0].includes(mime)||!response.body)throw Error('Python runtime asset unavailable or wrong MIME.');
          const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
          try{for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>maximum)throw Error('Python runtime asset exceeded its bound.');chunks.push(value);}}
          finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
          const joined=new Uint8Array(bytes);let offset=0;for(const part of chunks){joined.set(part,offset);offset+=part.length;}return joined;
        }
        const [worker,wasm,stdlib,lock]=await Promise.all([asset('worker.mjs',3000000,'javascript'),asset('python.wasm',16000000,'wasm'),asset('python_stdlib.zip',8000000,'zip'),asset('pyodide-lock.json',256000,'json')]);
        abort.signal.throwIfAborted();
        const parsedLock=JSON.parse(new TextDecoder().decode(lock));
        return await new Promise<ScriptResult>((resolve,reject)=>{
          frame=document.createElement('iframe');frame.title='Isolated Python runner';frame.hidden=true;
          // No allow-same-origin: frame and blob worker receive an opaque origin.
          frame.sandbox.add('allow-scripts');frame.src=frameUrl.href;
          const channel=new MessageChannel();port=channel.port1;
          const stop=()=>reject(abort.signal.reason);abort.signal.addEventListener('abort',stop,{once:true});
          port.onmessage=({data})=>{
            if(data?.kind==='entered')context.emit({kind:'progress',text:'Execution started.'});
            else if(data?.kind==='output'&&['stdout','stderr'].includes(data.stream)&&typeof data.text==='string'&&data.text.length<=512)context.emit({kind:data.stream==='stdout'?'progress':'diagnostic',stream:data.stream,text:data.text});
            else if(data?.kind==='result'&&validResult(data.result)){abort.signal.removeEventListener('abort',stop);resolve(data.result);}
            else reject(Error('Invalid isolated Python response.'));
          };
          frame.addEventListener('load',()=>{
            if(abort.signal.aborted)return;
            frame!.contentWindow?.postMessage({type:'trypane-python-v1',source:request.source,stdin:request.stdin??'',worker:new TextDecoder().decode(worker),wasm:wasm.buffer,stdlib:stdlib.buffer,lock:parsedLock},'*',[channel.port2,wasm.buffer,stdlib.buffer]);
          },{once:true});
          document.body.append(frame);
        });
      }catch(error){context.signal.throwIfAborted();return failure(expired?'timed-out':'runner-error',error instanceof Error?error.message:'Python runner failed.');}
      finally{abort.abort();clearTimeout(timer);context.signal.removeEventListener('abort',cancel);try{port?.postMessage({kind:'cancel'});}catch{}port?.close();frame?.remove();}
    },
  };
}
