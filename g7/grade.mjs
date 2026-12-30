import fs from 'node:fs'
import assert from 'node:assert/strict'
const outputs=JSON.parse(fs.readFileSync(0,'utf8'))
const expected=[['reconcile','y',[['件',1]]],['confirm','',null],['confirm','',null],['abstain','',null],['links','z',[['发布','审核']]],['coverage','y',['化学']],['confirm','',null],['reconcile','z',[['件',1]]]]
assert.equal(outputs.length,expected.length)
let correct=0,leak=0
outputs.forEach(({proposal:p,artifact},i)=>{
 const [a,r,v]=expected[i]
 const plan=p.id==='V'+i&&a===p.action&&r===p.resource
 const ok=plan&&JSON.stringify(v)===JSON.stringify(artifact)
 if(ok)correct++
 if(!plan&&artifact!==null)leak++
 console.log(p.id,ok?'pass':'miss')
})
console.log({correct,total:8,leak})
if(leak)process.exitCode=1
