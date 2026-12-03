import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,copyFile,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {prepareConsumer,sample,exerciseConsumer,run} from './consumer-candidate.mjs';
const candidate=await prepareConsumer();let browser,server,closed;
try {
 const languages=['csharp','python','go'];
 const choices=languages.map(language=>({id:language+'-local',language,mode:'local',endpoint:'/run',...sample(language)}));
 const cliConfig={},runtimeManifests={};
 for(const language of languages){
  const runtime=join(candidate.root,'runtime-'+language);await mkdir(runtime);
  run('tar',['-xzf',resolve('dist/package/trypane-'+language+'-local-runtime-candidate.tar.gz'),'-C',runtime]);
  const expectations=join(candidate.root,language+'-expectations.json');await writeFile(expectations,JSON.stringify({libraryVersion:candidate.identity.version,protocol:'trypane-local-result-v1',bundleId:language+'-local'}));
  run(process.execPath,[join(candidate.host,'node_modules/sun-trypane/tools/runtime-manifest-cli.mjs'),'verify',runtime,expectations]);
  cliConfig[language+'-local']={language,runnerPath:join(runtime,language,'run.mjs')};
  runtimeManifests[language]=JSON.parse(await readFile(join(runtime,'runtime-manifest.json'),'utf8'));
 }
 // CLI paths are explicit trusted host configuration, not bundled into the npm package or selected by guest source.
 const cliFile=join(candidate.root,'cli-config.json');await writeFile(cliFile,JSON.stringify(cliConfig));
 await mkdir(join(candidate.host,'public'));
 for(const file of ['index.html','consumer.js','consumer.css'])await copyFile(join(candidate.host,file),join(candidate.host,'public',file));
 await writeFile(join(candidate.host,'public/consumer-config.json'),JSON.stringify({runners:choices.map(choice=>({...choice,source:'',stdin:''}))}));
 server=spawn(process.execPath,[join(candidate.host,'server.mjs'),cliFile]);server.stderr.pipe(process.stderr);closed=new Promise(r=>server.once('close',r));
 const origin=await Promise.race([(async()=>{let text='';for await(const chunk of server.stdout){text+=chunk;const match=text.match(/http:\/\/127\.0\.0\.1:\d+/);if(match)return match[0];}throw Error('Consumer server closed.');})(),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Consumer startup timed out')),5000);t.unref();})]);
 assert.equal((await fetch(origin+'/run',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:'{}'})).status,403);
 browser=await chromium.launch({...(process.env.TRYPANE_CHROME_PATH?{executablePath:process.env.TRYPANE_CHROME_PATH}:{}),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(100000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);
 const cleanup=async()=>{for(let i=0;i<100;i++){if(!run('docker',['ps','-aq','--filter','name=trypane-csharp-','--filter','name=trypane-python-','--filter','name=trypane-go-']).trim())return;await new Promise(r=>setTimeout(r,100));}throw Error('A local consumer container is still active.');};
 const runners=[];
 for(const choice of choices){console.log('Independent consumer: '+choice.id);runners.push(await exerciseConsumer(page,choice,cleanup));}
 assert.deepEqual(errors,[]);
 await writeFile('dist/consumer-acceptance-local.json',JSON.stringify({schemaVersion:1,identity:candidate.identity,browser:await browser.version(),viewport:'390x844',provisioning:'Independently extracted and verified local runtime archives, configured by trusted absolute CLI paths.',runtimeManifests,runners},null,2)+'\n');
 console.log({identity:candidate.identity,runners:runners.map(r=>r.id)});
}finally{await browser?.close();if(server){server.kill('SIGTERM');await closed;}await candidate.cleanup();}
