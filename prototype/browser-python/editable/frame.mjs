const appOrigin=document.querySelector('meta[name="app-origin"]').content;
const encode=TextEncoder.prototype.encode.bind(new TextEncoder());
const failure=(outcome,message)=>({kind:'result',result:{outcome,stdout:'',stderr:'',exitCode:null,truncated:false,diagnostics:[{severity:'error',phase:'unknown',message}]}});
function connect(event) {
  if(parent===window || event.source!==parent || event.origin!==appOrigin || event.data?.type!=='trypane-python-v1' || event.ports.length!==1)return;
  window.removeEventListener('message',connect);
  const port=event.ports[0], request=event.data;
  if(typeof request.source!=='string' || encode(request.source).length>8192 || typeof request.stdin!=='string' || encode(request.stdin).length>4096 ||
      typeof request.worker!=='string' || request.worker.length>3000000 || !(request.wasm instanceof ArrayBuffer) || request.wasm.byteLength>16000000 ||
      !(request.stdlib instanceof ArrayBuffer) || request.stdlib.byteLength>8000000 || typeof request.lock!=='object' || request.lock===null) {port.postMessage(failure('invalid-request','Invalid Python payload.'));port.close();return;}
  const key=Array.from(crypto.getRandomValues(new Uint32Array(8)),v=>v.toString(16).padStart(8,'0')).join('');
  const url=URL.createObjectURL(new Blob([request.worker],{type:'text/javascript'}));
  let worker,ended=false,bytes=0,entries=0,forged=0,entered=false;
  const streams={stdout:'',stderr:''};
  const fail=(outcome,message)=>{const result=failure(outcome,message);result.result.stdout=streams.stdout;result.result.stderr=streams.stderr;result.result.truncated=outcome==='limit-exceeded';return result;};
  let timer=setTimeout(()=>finish(fail('timed-out','Python startup timed out.')),45000);
  function stop(){if(ended)return;ended=true;clearTimeout(timer);worker?.terminate();URL.revokeObjectURL(url);port.close();window.removeEventListener('pagehide',stop);}
  function finish(message){if(!ended){port.postMessage(message);stop();}}
  port.onmessage=({data})=>{if(data?.kind==='cancel')stop();};
  window.addEventListener('pagehide',stop,{once:true});
  try{worker=new Worker(url);}catch{finish(fail('runner-error','Opaque Python worker could not start.'));return;}
  worker.onerror=()=>finish(fail('runner-error','Python worker failed.'));
  worker.onmessageerror=()=>finish(fail('runner-error','Unreadable Python response.'));
  worker.onmessage=({data})=>{
    if(ended)return;
    // The guest can call self.postMessage; it cannot access this one-run key or port.
    if(data?.key!==key){if(++forged>32)finish(fail('runner-error','Too many invalid worker messages.'));return;}
    if(data.kind==='entered'&&!entered){entered=true;clearTimeout(timer);timer=setTimeout(()=>finish(fail('timed-out','Python execution timed out.')),2000);port.postMessage({kind:'entered'});}
    else if(data.kind==='output'&&['stdout','stderr'].includes(data.stream)&&typeof data.text==='string'&&data.text.length<=512){
      bytes+=encode(data.text).length;entries++;
      if(bytes>16384||entries>100){finish(fail('limit-exceeded','Python output limit reached.'));return;}
      streams[data.stream]+=data.text;port.postMessage({kind:'output',stream:data.stream,text:data.text});
    }else if(data.kind==='limit'){const message=fail('limit-exceeded','Python output limit reached.');message.result.truncated=true;finish(message);}
    else if(data.kind==='result'){const result=data.result;let valid=false;try{valid=encode(JSON.stringify(result)).length<=24000;}catch{}
      if(valid)finish({kind:'result',result});else finish(fail('runner-error','Python result exceeded its bounds.'));
    }else finish(fail('runner-error','Invalid Python worker response.'));
  };
  worker.postMessage({key,wasm:request.wasm,stdlib:request.stdlib,lock:request.lock,source:request.source,stdin:request.stdin},[request.wasm,request.stdlib]);
}
window.addEventListener('message',connect);
