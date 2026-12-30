import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
const read=n=>fs.readFileSync(path.join(import.meta.dirname,n),'utf8')
for(const row of read('LOCK').trim().split('\n')){
 const [sum,file]=row.split('  ')
 assert.equal(crypto.createHash('sha256').update(read(file)).digest('hex'),sum)
}
const [base,split]=process.argv.slice(2)
const cases=split==='free'?read('free.tsv').trim().split('\n').map((line,id)=>{const [truth,...items]=line.split('\t');return {group:'free',id,truth,items}}):JSON.parse(read(split+'.json'))
const {localStudy}=await import(pathToFileURL(path.resolve(base,'study.mjs')))
const root=fs.mkdtempSync(path.join(os.tmpdir(),'scope-'))
try{
 fs.mkdirSync(path.join(root,'材料'))
 const rows=cases.map(({id,truth,items,group})=>{
  const transitions=[]
  for(let end=1;end<=items.length;end++){
   fs.writeFileSync(path.join(root,'材料','demo.md'),'# 场馆记录？\n'+items.slice(0,end).map((s,i)=>'支持 | '+String.fromCharCode(97+i)+' | '+s).join('\n'))
   const p=localStudy(root,false,x=>x[0])
   transitions.push({step:end,observed:p.semantic.verdict,reason:p.semantic.reason,pending:p.semantic.pending,refs:p.rows.map(r=>r.ref)})
  }
  const final=transitions.at(-1)
  const pred=final.observed==='N'&&final.pending?'A':final.observed
  return {id,group,truth,pred,transitions}
 })
 const count=rs=>{
  const n=f=>rs.filter(f).length
  return {n:rs.length,P:n(r=>r.truth==='P'),N:n(r=>r.truth==='N'),U:n(r=>r.truth==='U'),alerts:n(r=>r.pred==='P'&&r.truth==='P'),compatible:n(r=>r.pred==='N'&&r.truth==='N'),miss:n(r=>r.truth==='P'&&r.pred!=='P'),fp:n(r=>r.truth==='N'&&r.pred==='P'),unsafe:n(r=>r.truth==='U'&&r.pred!=='A'),abstain:n(r=>r.pred==='A'),pending:n(r=>r.transitions.at(-1).pending)}
 }
 const summary=count(rows)
 console.error(split,JSON.stringify(summary))
 console.log(JSON.stringify({version:JSON.parse(fs.readFileSync(path.resolve(base,'package/package.json'))).version,split,summary,groups:Object.fromEntries([...new Set(rows.map(r=>r.group))].map(g=>[g,count(rows.filter(r=>r.group===g))])),rows},null,2))
}finally{fs.rmSync(root,{recursive:true,force:true})}
