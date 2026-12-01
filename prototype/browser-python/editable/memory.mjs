// Patch only the defined Wasm memory's maximum; fail closed on a changed layout.
const encode = value => { const out=[]; do { let byte=value & 127; value=Math.floor(value/128); out.push(byte | (value ? 128 : 0)); } while(value); return out; };
export function capPythonMemory(bytes, maximumPages = 4096) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 8 || bytes[0] !== 0 || bytes[1] !== 97 || bytes[2] !== 115 || bytes[3] !== 109) throw Error('Invalid Wasm input.');
  let position=8, changed=false; const parts=[bytes.slice(0,8)];
  function read() {let value=0,shift=0,byte;do{if(position>=bytes.length || shift>28)throw Error('Invalid Wasm LEB.');byte=bytes[position++];value+=(byte&127)*2**shift;shift+=7;}while(byte&128);return value;}
  while(position<bytes.length) {
    const start=position, id=bytes[position++], length=read(), end=position+length;
    if(end>bytes.length)throw Error('Invalid Wasm section.');
    if(id===5) {
      if(changed || read()!==1 || read()!==1)throw Error('Expected one unshared defined bounded memory.');
      const minimum=read(), maximum=read();
      if(position!==end || minimum!==480 || maximum!==65536 || maximumPages<minimum || maximumPages>=maximum)throw Error('Unexpected pinned Python memory limits.');
      const payload=Uint8Array.from([1,1,...encode(minimum),...encode(maximumPages)]);
      parts.push(Uint8Array.from([5,...encode(payload.length)]),payload);changed=true;
    } else parts.push(bytes.slice(start,end));
    position=end;
  }
  if(!changed)throw Error('Missing Wasm memory.');
  const output=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));let offset=0;for(const part of parts){output.set(part,offset);offset+=part.length;}
  if(!WebAssembly.validate(output))throw Error('Invalid capped Python Wasm.');
  return output;
}
