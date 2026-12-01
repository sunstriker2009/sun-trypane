import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {RunController} from 'sun-trypane';
import {createGoLocalAdapter} from 'sun-trypane/adapters/go-local';
const program=(imports,body)=>`package main\n${imports?`import (${imports})`:''}\nfunc main(){${body}}`;
const cases=[
  {name:'arithmetic and changed source',source:program('"fmt"','sum:=0; for i:=1;i<=5;i++{sum+=i}; fmt.Println(sum)'),outcome:'completed',stdout:'15\n'},
  {name:'JSON transform',source:program('"encoding/json";"fmt";"os"','var values []int; if err:=json.NewDecoder(os.Stdin).Decode(&values);err!=nil{panic(err)}; sum:=0; for _,v:=range values{sum+=v};fmt.Println(sum)'),stdin:'[10,12,20]',outcome:'completed',stdout:'42\n'},
  {name:'Unicode stdin and EOF',source:program('"fmt";"io";"os"','data,_:=io.ReadAll(os.Stdin); rest,_:=io.ReadAll(os.Stdin); fmt.Printf("%s\\nEOF:%d\\n",data,len(rest))'),stdin:'élan\n東京',outcome:'completed',stdout:'élan\n東京\nEOF:0\n'},
  {name:'separate streams and no newline',source:program('"fmt";"os"','fmt.Print("ok");fmt.Fprint(os.Stderr,"note")'),outcome:'completed',stdout:'ok',stderr:'note'},
  {name:'standard-library import',source:program('"fmt";"math";"strings";"sort"','a:=[]int{3,1,2};sort.Ints(a);fmt.Println(a,math.Sqrt(81),strings.ToUpper("go"))'),outcome:'completed',stdout:'[1 2 3] 9 GO\n'},
  {name:'compiler error',source:program('','missing()'),outcome:'script-error',diagnostic:/main.go:3:\d+: undefined: missing/},
  {name:'panic preserves pending output',source:program('"fmt"','fmt.Print("before");panic("failure")'),outcome:'script-error',stdout:'before',diagnostic:/panic: failure/},
  {name:'guest exit 124',source:program('"os"','os.Exit(124)'),outcome:'script-error',exitCode:124},
  {name:'guest exit 125',source:program('"os"','os.Exit(125)'),outcome:'script-error',exitCode:125},
  {name:'nonroot filesystem/network restrictions',source:program('"fmt";"os";"net";"time"','if os.Getuid()!=65532{panic("root")}; if err:=os.WriteFile("/opt/trypane/forbidden",[]byte("x"),0600);err==nil{panic("writable root")}; c,err:=net.DialTimeout("tcp","1.1.1.1:80",time.Second);if err==nil{c.Close();panic("network")};fmt.Println("Restricted")'),outcome:'completed',stdout:'Restricted\n'},
  {name:'container memory ceiling',source:program('"runtime"','b:=make([]byte,1024*1024*1024);for i:=range b{b[i]=1};runtime.KeepAlive(b)'),outcome:'script-error'},
  {name:'UTF-8 source bound' ,source:'é'.repeat(16385),outcome:'invalid-request'},
  {name:'UTF-8 stdin bound',source:program('',''),stdin:'😀'.repeat(8193),outcome:'invalid-request'},
  {name:'output limit',source:program('"fmt";"strings"','fmt.Print(strings.Repeat("x",100000))'),outcome:'limit-exceeded',truncated:true},
  {name:'real external deadline',source:program('','for {}'),outcome:'timed-out'},
  {name:'recovery',source:program('"fmt"','fmt.Println("Recovered")'),outcome:'completed',stdout:'Recovered\n'},
];
const states=[],acceptance=[];let entered;
const controller=new RunController(createGoLocalAdapter({runnerPath:process.argv[2]}),state=>states.push(state),entry=>{if(entry.text.includes('Running'))entered?.();});
async function execute(entry){await controller.start(()=>({language:'go',source:entry.source,stdin:entry.stdin??''}));const state=states.at(-1);assert.equal(state.status,'succeeded');const result=state.result;
 assert.equal(result.outcome,entry.outcome,entry.name);for(const key of ['stdout','stderr','exitCode','truncated'])if(entry[key]!==undefined)assert.equal(result[key],entry[key],entry.name);
 if(entry.diagnostic){assert.match(result.stderr,entry.diagnostic,entry.name);assert.equal(result.diagnostics[0].phase,'unknown');}
 assert.equal(execFileSync('docker',['ps','-aq','--filter','name=trypane-go-'],{encoding:'utf8'}).trim(),'','Completion follows Docker cleanup.');acceptance.push({name:entry.name,outcome:result.outcome});return result;}
for(const entry of cases){console.error(entry.name);await execute(entry);}
const started=new Promise(resolve=>{entered=resolve;});
const active=controller.start(()=>({language:'go',source:program('"fmt";"time"','fmt.Println("Running");time.Sleep(time.Hour)')}));
await Promise.race([started,new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Go guest did not enter')),60000);t.unref();})]);controller.cancel();await active;assert.equal(states.at(-1).status,'cancelled');
await execute(cases.at(-1));controller.dispose();console.log(JSON.stringify({acceptance,cancelled:true}));
