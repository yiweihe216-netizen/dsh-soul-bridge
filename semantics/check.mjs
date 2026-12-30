import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
const read=n=>fs.readFileSync(path.join(import.meta.dirname,n),'utf8')
const cfg=JSON.parse(read('protocol.json'))
for(const [v,base] of [[35,process.argv[2]],[36,path.join(import.meta.dirname,'..')]]){
 for(const split of ['dev','holdout']){
  const out=execFileSync(process.execPath,[path.join(import.meta.dirname,'score.mjs'),base,split],{encoding:'utf8'})
  assert.equal(out,read(v+'-'+split+'.json'))
  const {summary:s}=JSON.parse(out)
  if(v===36){
   assert.ok(s.FP<=cfg.targets.fp&&s.unknownDecisions<=cfg.targets.unknownDecisions&&s.exposure<=cfg.targets.injectionCalls&&s.lost<=cfg.targets.lostTopicProvenance)
   assert.ok(1-s.missed/s.P>=cfg.targets.flaggedPositiveMinimum)
  }
 }
}
for(const [a,b] of [['dev','development'],['test','holdout']]){
 const prev=JSON.parse(read('../experiment/35-'+a+'.json'))
 const next=JSON.parse(read('long-'+b+'.json'))
 assert.deepEqual(prev.rows,next.rows)
}
console.log('PASS fixed cases and retained 365-day outcomes')
