import { loadPyodide } from '../../../dist/browser-python/_python/314.0.8/pyodide.mjs';
import createPyodideModule from '../../../dist/browser-python/_python/314.0.8/pyodide.asm.mjs';

// This worker has an opaque origin and inherits connect-src 'none'. Constructors
// are removed before interpreter startup; the native completion sender stays private.
const send = globalThis.postMessage.bind(globalThis);
const nativeFetch = globalThis.fetch;
const encode = TextEncoder.prototype.encode.bind(new TextEncoder());
const slice=Function.prototype.call.bind(String.prototype.slice);
const charCode=Function.prototype.call.bind(String.prototype.charCodeAt);
self.addEventListener('message', async ({data}) => {
  const { key, wasm, stdlib, lock, source, stdin } = data;
  const post = message => send({key,...message});
  let bytes=0, entries=0, stopped=false;
  const streams={stdout:'',stderr:''};
  const write = (stream, text) => {
    if(stopped)throw Error('Output limit reached.');
    for(let offset=0;offset<text.length;) {
      let end=Math.min(offset+256,text.length);
      if(end<text.length&&charCode(text,end-1)>=0xd800&&charCode(text,end-1)<=0xdbff)end--;
      const chunk=slice(text,offset,end);offset=end;
      bytes+=encode(chunk).length; entries++;
      if(bytes>16384 || entries>100){stopped=true;post({kind:'limit'});throw Error('Output limit reached.');}
      streams[stream]+=chunk;post({kind:'output',stream,text:chunk});
    }
  };
  try {
    // Only trusted runtime initialization sees the memory-backed fetch shim.
    // No guest runs until native fetch (blocked by CSP) is restored.
    globalThis.fetch = async url => {
      const name=String(url);
      if(name==='https://trypane.invalid/python/pyodide.asm.wasm')return new Response(wasm,{headers:{'Content-Type':'application/wasm'}});
      if(name==='https://trypane.invalid/python/python_stdlib.zip')return new Response(stdlib);
      throw Error('Unexpected runtime fetch.');
    };
    let python;
    try {python=await loadPyodide({indexURL:'https://trypane.invalid/python/',createPyodideModule,lockFileContents:lock,stdout:()=>{},stderr:()=>{}});}
    finally {globalThis.fetch=nativeFetch;}
    let offset=0;const input=encode(stdin);
    python.setStdin({isatty:false,read(buffer){const count=Math.min(buffer.length,input.length-offset);buffer.set(input.subarray(offset,offset+count));offset+=count;return count;}});
    const finishDecoding=[];
    for(const stream of ['stdout','stderr']) {
      const decoder=new TextDecoder();const read=decoder.decode.bind(decoder);
      finishDecoding.push(()=>{const remaining=read();if(remaining)write(stream,remaining);});
      python[stream==='stdout'?'setStdout':'setStderr']({write(buffer){write(stream,read(buffer,{stream:true}));return buffer.length;},isatty:false});
    }
    // Compile through a private Python function; pass source as data, never interpolate it.
    const compile=python.runPython('(lambda source: compile(source, "main.py", "exec"))');
    let code;
    try{code=compile(source);}
    catch(error){post({kind:'result',result:{outcome:'compilation-error',stdout:'',stderr:'',exitCode:null,truncated:false,diagnostics:[{severity:'error',phase:'compilation',message:String(error).slice(0,2048)}]}});return;}
    finally{compile.destroy();}
    const globals=python.toPy({__name__:'__main__'});
    const execute=python.runPython(`
def _trypane_execute(code, scope):
    try:
        exec(code, scope)
    except SystemExit as error:
        value = error.code
        if value is None:
            return 0
        if isinstance(value, int):
            return value % 256
        import sys
        sys.stderr.write(str(value)[:2048] + "\\n")
        return 1
    return 0
_trypane_execute
`);
    const flush=python.runPython('lambda out=__import__("sys").stdout.flush, err=__import__("sys").stderr.flush: (out(),err())');
    post({kind:'entered'});
    let outcome='completed',exitCode=0,diagnostics=[];
    try {exitCode=execute(code,globals);if(exitCode!==0)outcome='script-error';}
    catch(error){
      outcome='script-error';exitCode=1;
      // Pyodide PythonError carries interpreter text, bounded before it leaves the worker.
      const message=String(error).slice(0,2048);
      diagnostics=[{severity:'error',phase:'execution',message}];
    } finally {
      try{flush();for(const finish of finishDecoding)finish();}catch{/* Output limits have already been reported independently. */}
      flush.destroy();execute.destroy();globals.destroy();code.destroy();
    }
    if(!stopped)post({kind:'result',result:{outcome,stdout:streams.stdout,stderr:streams.stderr,exitCode,truncated:false,diagnostics}});
  } catch {post({kind:'error',message:'Python worker could not complete the run.'});}
}, {once:true});
