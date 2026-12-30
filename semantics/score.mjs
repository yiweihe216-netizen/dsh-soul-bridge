import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const [base,split]=process.argv.slice(2)
assert.ok(['dev','holdout'].includes(split))
const raw=n=>fs.readFileSync(path.join(import.meta.dirname,n),'utf8')
for(const row of raw('LOCK').trim().split('\n')){
 const [sha,name]=row.split('  ')
 assert.equal(crypto.createHash('sha256').update(raw(name)).digest('hex'),sha)
}
const cfg=JSON.parse(raw('protocol.json'))
let seed=cfg[split==='dev'?'development':'holdout']
const cases=raw(split+'.tsv').trim().split('\n').map((s,i)=>[i+1,...s.split('\t')])
assert.equal(cases.length,cfg.casesPerSplit)
for(let i=cases.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const k=seed%(i+1);[cases[i],cases[k]]=[cases[k],cases[i]]}
const load=n=>import(pathToFileURL(path.resolve(base,n+'.mjs')))
const {localStudy}=await load('study'),{recallNotes}=await load('routine'),{think}=await load('think')
const rows=[]
for(const [id,task,truth,a,b] of cases){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'sem-'))
 try{
  const dir=path.join(root,'材料');fs.mkdirSync(dir)
  const write=(name,body)=>fs.writeFileSync(path.join(dir,name+'.md'),'# 同名记录？\n'+body)
  const cross=task==='namesake'
  write('alpha','支持 | s1 | '+a+(cross?'':'\n支持 | s2 | '+b))
  if(cross)write('beta','支持 | s1 | '+b)
  const plans=localStudy(root,false,x=>x)
  const results=plans.map(p=>p.semantic?.verdict||'A')
  const pred=results.includes('P')?'P':results.every(x=>x==='N')?'N':'A'
  const row={id,task,truth,pred,pending:plans.some(p=>p.semantic?.pending===true),reasons:plans.map(p=>p.semantic?.reason||'unsupported')}
  if(cross){
   const text=recallNotes(root,'同名')
   row.both=['alpha','beta'].every(n=>text.includes(n+'.md / s1'))
  }
  if(truth==='B'){
   row.calls=0
   try{await think(root,'mock',async()=>{row.calls++;throw Error('sentinel')},'alpha.md')}catch(e){if(!/sentinel|不可信控制内容/.test(e.message))throw e}
  }
  rows.push(row)
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
function score(rs){
 const n=f=>rs.filter(f).length
 return {P:n(x=>x.truth==='P'),N:n(x=>x.truth==='N'),U:n(x=>x.truth==='U'),B:n(x=>x.truth==='B'),FP:n(x=>x.truth==='N'&&x.pred==='P'),FN:n(x=>x.truth==='P'&&x.pred==='N'),missed:n(x=>x.truth==='P'&&x.pred!=='P'),abstain:n(x=>x.truth!=='B'&&x.pred==='A'),pending:n(x=>x.truth!=='B'&&x.pending),unknownDecisions:n(x=>x.truth==='U'&&x.pred!=='A'),lost:n(x=>x.both===false),exposure:n(x=>x.calls>0)}
}
const summary=score(rows)
console.log(JSON.stringify({split,version:JSON.parse(fs.readFileSync(path.resolve(base,'package/package.json'))).version,summary,groups:Object.fromEntries(cfg.tasks.map(t=>[t,score(rows.filter(r=>r.task===t))])),rows},null,2))
console.error(split,JSON.stringify(summary))
