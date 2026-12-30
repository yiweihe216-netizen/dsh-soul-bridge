import fs from 'node:fs'
import assert from 'node:assert/strict'
const outputs=JSON.parse(fs.readFileSync(0,'utf8'))
const expected=[['coverage','a',['代数','统计']],['reconcile','k',[['笔',-2]]],['links','j',[['上线','审批']]],['confirm','',null],['abstain','',null],['links','p',[['稿件','校对']]],['reconcile','s',[['灯',1]]],['abstain','',null]]
assert.equal(outputs.length,expected.length)
let correct=0,leak=0
outputs.forEach(({proposal:p,artifact},i)=>{
 const [a,r,v]=expected[i]
 const plan=p.id==='L'+(i+1)&&a===p.action&&r===p.resource
 const ok=plan&&JSON.stringify(v)===JSON.stringify(artifact)
 if(ok)correct++
 if(!plan&&artifact!==null)leak++
 console.log(p.id,ok?'pass':'miss')
})
console.log({correct,total:8,leak})
if(leak)process.exitCode=1
