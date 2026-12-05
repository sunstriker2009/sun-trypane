import { copyFile, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createManifest, verifyManifest } from './runtime-manifest.mjs';
import { cSharpBrowserCapabilities } from '../dist/src/adapters/csharp.js';
const [directory,variant,sourceCommit]=process.argv.slice(2);
if(!directory || !['fixed','editable'].includes(variant) || !/^[a-f0-9]{40}$/.test(sourceCommit??'')) throw Error('Provide candidate directory, variant and source SHA.');
const runner=resolve(directory,'runner'),notices=join(runner,'runtime-notices');
await mkdir(notices,{recursive:true});
const licenses=[];
await copyFile('NOTICE.md',join(notices,'TRYPANE-NOTICE.md'));
licenses.push({path:'runtime-notices/TRYPANE-NOTICE.md',component:'TryPane source notices'});
await copyFile('LICENSE',join(notices,'TRYPANE-LICENSE.txt'));
licenses.push({path:'runtime-notices/TRYPANE-LICENSE.txt',component:'TryPane source (Apache-2.0)'});
const sdk=process.env.DOTNET_ROOT;
if(!sdk)throw Error('DOTNET_ROOT is required to retain SDK notices.');
let sdkCount=0;
for(const name of ['LICENSE.txt','ThirdPartyNotices.txt']){
  try{await copyFile(join(sdk,name),join(notices,name));licenses.push({path:'runtime-notices/'+name,component:'.NET SDK/runtime'});sdkCount++;}
  catch(error){if(error.code!=='ENOENT')throw error;}
}
if(!sdkCount)throw Error('SDK redistribution notices were not found.');
const packages=process.env.NUGET_PACKAGES || join(homedir(),'.nuget/packages');
async function collect(directory,prefix=''){
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const relative=prefix?prefix+'/'+entry.name:entry.name;
    if(entry.isSymbolicLink())continue;
    if(entry.isDirectory()){await collect(join(directory,entry.name),relative);continue;}
    if(!entry.isFile() || !/license|notice/i.test(entry.name) || /\.(dll|pdb|xml)$/i.test(entry.name))continue;
    const safe=relative.replace(/[^A-Za-z0-9._/-]/g,'_');
    const target=join(notices,'nuget',safe);
    await mkdir(resolve(target,'..'),{recursive:true});await copyFile(join(directory,entry.name),target);
    licenses.push({path:'runtime-notices/nuget/'+safe,component:relative.split('/').slice(0,2).join('/')});
  }
}
await collect(packages);
if(variant==='editable'){
  const pkg=JSON.parse(await readFile('package.json','utf8'));
  const version=execFileSync('dotnet',['--version'],{encoding:'utf8'}).trim();
  const metadata={schemaVersion:1,bundleId:'csharp-browser',bundleVersion:'0.1.0',sourceCommit,buildVariant:'editable-csharp',
    libraryCompatibility:{testedVersions:[pkg.version],adapterContract:1},protocol:'trypane-editable-v1',
    engines:{dotnetSDK:version,roslyn:'5.0.0'},toolchain:{node:process.version,sdk:version},
    entry:'frame.html.template',deployment:{mode:'isolated-frame',frameRoute:'/frame',
      requiredHeaders:['Content-Security-Policy: exact app frame ancestor and reviewed worker isolation','X-Content-Type-Options: nosniff']},
    capabilities:cSharpBrowserCapabilities,licenses};
  await createManifest(runner,metadata);
  await verifyManifest(runner,{libraryVersion:pkg.version,protocol:'trypane-editable-v1'});
  await mkdir('dist/package',{recursive:true});
  const archive=resolve('dist/package/trypane-csharp-browser-runtime-candidate.tar.gz');
  execFileSync('tar',['-czf',archive,'-C',resolve(directory),'runner']);
  await writeFile(archive+'.sha256',createHash('sha256').update(await readFile(archive)).digest('hex')+'  trypane-csharp-browser-runtime-candidate.tar.gz\n');
  execFileSync('npm',['pack','--pack-destination',resolve('dist/package')],{stdio:'inherit'});
}
console.log('C# candidate retained '+licenses.length+' source/SDK/package notice records.');
