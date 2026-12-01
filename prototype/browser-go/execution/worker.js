// Feasibility probe only. It does not expose an editable execution adapter.
importScripts('./wasm_exec.js');
self.addEventListener('message',async({data})=>{
  const started=performance.now(),output=[],blocked=[];
  const log=console.log;console.log=(...args)=>output.push(args.join(' '));
  const open=fs.open;fs.open=(path,flags,mode,callback)=>{blocked.push({path:String(path),operation:'open'});open(path,flags,mode,callback);};
  // Supply only a working directory; retain the stock bridge's filesystem stubs.
  process.cwd=()=>'/';
  const go=new Go();go.argv=data.operation==='version'?['compile','-V']:['compile','-p','main','-o','snippet.o','main.go'];
  go.env={GOOS:'js',GOARCH:'wasm',GOROOT:'/go',PWD:'/'};let exitCode=null;
  go.exit=code=>{exitCode=code;};
  try{const response=await fetch('./compile.wasm');if(!response.ok)throw Error('Compiler unavailable.');const bytes=await response.arrayBuffer();const instance=await WebAssembly.instantiate(bytes,go.importObject);await go.run(instance.instance);
    postMessage({operation:data.operation,exitCode,output:output.join('\n').slice(0,4096),blocked,wasmBytes:bytes.byteLength,totalMs:performance.now()-started});
  }catch(error){postMessage({operation:data.operation,exitCode,error:String(error).slice(0,2048),output:output.join('\n').slice(0,4096),blocked,totalMs:performance.now()-started});}
  finally{console.log=log;}
},{once:true});
