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
