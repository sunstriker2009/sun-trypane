import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validateConsumerReports,browserRunners} from '../tools/consumer-report.mjs';
const report=id=>({schemaVersion:1,identity:{packageSha256:'a'.repeat(64),sourceCommit:'b'.repeat(40),version:'0.2.0-dev.0'},browser:'Chromium test fixture',runners:[{id,language:id.split('-')[0],environment:'browser',checks:Object.fromEntries(['api','pane','editedSource','presetInput','errors','cancel','recovery','cleanup','dispose'].map(k=>[k,true])),observations:['api','pane'].map(mode=>({mode,firstMs:10,repeatMs:8,cacheScope:'fixture observations'}))}]});
test('consumer acceptance joins only complete evidence for one identical candidate',()=>{
 const result=validateConsumerReports(browserRunners.map(report),browserRunners);assert.equal(result.runners.length,3);assert.equal(result.identity.packageSha256,'a'.repeat(64));
});
test('acceptance refuses missing, duplicate and unsupported browser runner claims',()=>{
 assert.throws(()=>validateConsumerReports([report('javascript-browser')],browserRunners),/Missing claimed/);
 assert.throws(()=>validateConsumerReports([report('javascript-browser'),report('javascript-browser')],browserRunners),/duplicate/);
 assert.throws(()=>validateConsumerReports([...browserRunners.map(report),report('go-browser')],browserRunners),/Unexpected/);
});
test('acceptance refuses package/source mismatch and incomplete installed pane/disposal evidence',()=>{
 for(const field of ['packageSha256','sourceCommit','version']){const reports=browserRunners.map(report);reports[1].identity[field]='different';assert.throws(()=>validateConsumerReports(reports,browserRunners),/different candidates/);}
 for(const check of ['pane','api','dispose','cleanup']){const reports=browserRunners.map(report);reports[0].runners[0].checks[check]=false;assert.throws(()=>validateConsumerReports(reports,browserRunners),/Incomplete/);}
});
test('acceptance refuses fabricated timing/empty browser observations',()=>{
 const reports=browserRunners.map(report);reports[1].runners[0].observations[0].firstMs=-1;assert.throws(()=>validateConsumerReports(reports,browserRunners),/observations/);
 reports[1]=report('csharp-browser');reports[1].browser='not run';assert.throws(()=>validateConsumerReports(reports,browserRunners),/browser evidence/);
});

test('archive evidence requires the renamed package basename and matching retained bytes', async()=>{
 const {mkdtemp,writeFile,rename,readFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {createHash}=await import('node:crypto');const {execFileSync}=await import('node:child_process');
 const root=await mkdtemp(join(tmpdir(),'trypane-evidence-'));
 try {
  const bytes=Buffer.from('retained fixture bytes'),digest=createHash('sha256').update(bytes).digest('hex');
  for(const id of browserRunners){const r=report(id);r.identity.packageSha256=digest;await writeFile(join(root,'consumer-acceptance-'+id+'.json'),JSON.stringify(r));}
  const old=join(root,'sun-trypane-0.2.0-dev.0.tgz'),current=join(root,'trypane-0.2.0-dev.0.tgz'),output=join(root,'aggregate.json');
  await writeFile(old,bytes);
  const validate=()=>execFileSync(process.execPath,['tools/consumer-report.mjs','browser',root,output],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  assert.throws(validate,error=>/Missing exact package archive/.test(error.stderr.toString()));
  await rename(old,current);assert.match(validate(),new RegExp('M46_CANDIDATE_SHA256='+digest));
  assert.equal(JSON.parse(await readFile(output,'utf8')).identity.packageSha256,digest);
  await writeFile(current,'altered');assert.throws(validate,error=>/Retained npm bytes differ/.test(error.stderr.toString()));
 }finally{await rm(root,{recursive:true,force:true});}
});
