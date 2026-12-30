import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto'
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const versions=[22,26,34,35],dirs=process.argv.slice(2)
assert.equal(dirs.length,4)
const paired=new Map()
await Promise.all(versions.map(async(v,i)=>{
 const base=path.resolve(dirs[i])
 for(const [name,split,script] of [['dev.json','development','run'],['test.json','holdout','run'],['continuity.jsonl',null,'continuity']]){
  const {stdout}=await promisify(execFile)(process.execPath,[path.join(import.meta.dirname,script+'.mjs'),base,...(split?[split]:[])],{timeout:180000})
  const saved=fs.readFileSync(path.join(import.meta.dirname,v+'-'+name),'utf8')
  assert.equal(sha(stdout),sha(saved),v+' '+name)
  const data=stdout.trim().split('\n').map(x=>JSON.parse(x))
  const inputs=data.map(x=>[x.seed,(x.rows||x.events).map(({day,task,target,input,correct,opposite,phase})=>[day,task,target,input,correct,opposite,phase])])
  const fingerprint=sha(JSON.stringify(inputs))
  if(!paired.has(name))paired.set(name,fingerprint)
  assert.equal(fingerprint,paired.get(name))
  if(v===35&&split)assert.ok(Object.values(data[0].summary).every(x=>x.pass))
  console.log('PASS',v,name,'input',fingerprint,'raw',sha(stdout))
 }
}))
