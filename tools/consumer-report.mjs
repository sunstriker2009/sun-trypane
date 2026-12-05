import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
export const browserRunners=['javascript-browser','csharp-browser','python-browser'];
export const localRunners=['csharp-local','python-local','go-local'];
export function validateConsumerReports(reports,expected){
 if(!reports.length)throw Error('Missing consumer reports.');
 const identity=reports[0].identity;
 if(!/^[a-f0-9]{64}$/.test(identity?.packageSha256??'')||!/^[a-f0-9]{40}$/.test(identity?.sourceCommit??'')||!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(identity.version??''))throw Error('Invalid candidate identity.');
 const seen=new Set();
 for(const report of reports){
  if(report.schemaVersion!==1||report.browser==='not run'||!report.browser)throw Error('Missing real browser evidence.');
  for(const field of ['packageSha256','sourceCommit','version'])if(report.identity?.[field]!==identity[field])throw Error('Consumer reports used different candidates.');
  for(const runner of report.runners??[]){
   if(!expected.includes(runner.id)||seen.has(runner.id))throw Error('Unexpected or duplicate runner claim.');seen.add(runner.id);
   if(runner.id!==runner.language+'-'+runner.environment)throw Error('Runner environment mismatch.');
   for(const check of ['api','pane','editedSource','presetInput','errors','cancel','recovery','cleanup','dispose'])if(runner.checks?.[check]!==true)throw Error('Incomplete installed consumer coverage: '+runner.id+'/'+check);
   if(!['api','pane'].every(mode=>runner.observations?.some(o=>o.mode===mode&&Number.isFinite(o.firstMs)&&o.firstMs>=0&&Number.isFinite(o.repeatMs)&&o.repeatMs>=0&&typeof o.cacheScope==='string')))throw Error('Missing first/repeat observations.');
  }
 }
 if(expected.some(id=>!seen.has(id)))throw Error('Missing claimed runners.');
 return {schemaVersion:1,identity,runners:reports.flatMap(r=>r.runners),browsers:[...new Set(reports.map(r=>r.browser))],limitations:['Browser Go and local JavaScript are not general library runner claims.','Linux/Docker and desktop Chromium evidence does not certify other hosts or phone/Safari.','First/repeat timings do not prove a cache hit or a controlled performance baseline.']};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [group,directory,output]=process.argv.slice(2);if(!['browser','local'].includes(group)||!directory||!output)throw Error('Provide browser/local, report directory and output.');
 const files=await readdir(directory,{recursive:true});const paths=files.filter(f=>/^consumer-acceptance-.*\.json$/.test(f.split('/').at(-1)));
 const reports=await Promise.all(paths.map(p=>readFile(join(directory,p),'utf8').then(JSON.parse)));
 const result=validateConsumerReports(reports,group==='browser'?browserRunners:localRunners);
 const archives=files.filter(f=>/^trypane-[^/]+\.tgz$/.test(f.split('/').at(-1)));if(!archives.length)throw Error('Missing exact package archive.');
 for(const archive of archives)if(createHash('sha256').update(await readFile(join(directory,archive))).digest('hex')!==result.identity.packageSha256)throw Error('Retained npm bytes differ from tested candidate.');
 await mkdir(resolve(output,'..'),{recursive:true});
 await writeFile(output,JSON.stringify(result,null,2)+'\n');console.log('M46_CANDIDATE_SHA256='+result.identity.packageSha256);console.log(JSON.stringify({group,sourceCommit:result.identity.sourceCommit,runners:result.runners.map(r=>r.id)}));
}
