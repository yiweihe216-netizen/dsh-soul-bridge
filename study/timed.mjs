import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
const [base,file]=process.argv.slice(2)
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const read=n=>fs.readFileSync(new URL('../evidence/'+n,import.meta.url),'utf8')
const raw=fs.readFileSync(file)
assert.equal(hash(raw),JSON.parse(read('chinese.json')).sha256)
const exclude=new Set(read('calibration.jsonl').trim().split('\n').map(s=>JSON.parse(s).id))
const {archive}=await import(pathToFileURL(path.resolve(base,'package/src/bridge.js')))
const seg=new Intl.Segmenter('zh',{granularity:'word'})
const terms=s=>{
 const t=s.normalize('NFKC').toLowerCase(),parts=t.match(/[\p{Script=Han}]+|[a-z0-9]+/gu)||[]
 return {character:new Set(parts.flatMap(p=>[...p])),word:new Set([...seg.segment(t)].filter(x=>x.isWordLike).map(x=>x.segment)),bigram:new Set(parts.flatMap(p=>/^[a-z0-9]/.test(p)?[p]:[...p].slice(1).map((v,i)=>p[i]+v)))}
}
const docs=JSON.parse(raw).data.flatMap(a=>a.paragraphs).map(p=>({...p,hash:hash(p.context)})).sort((a,b)=>a.hash.localeCompare(b.hash))
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zh-'))
try{
 const filename=path.join(tmp,'zh.db'),header={cwd:'/synthetic',agentPreset:'qq-girlfriend',chatKey:'private:111111',asOf:2}
 let db=new DatabaseSync(filename)
 const list=docs.map((_,i)=>({header:{...header,createdAt:1,id:'s'+i}}))
 const index=sid=>Number(sid.slice(1))
 const query={listSessions:async()=>list,readSession:async sid=>({session:list[index(sid)].header,events:[{seq:0,type:'user/message',data:{role:'user',source:{kind:'user'},content:[{type:'text',text:docs[index(sid)].context}]}}]})}
 const api=archive(db,query,{id:'live',header})
 const start=performance.now(),stat=await api('apply',(await api('preview')).token)
 const writeMs=performance.now()-start
 const entries=db.prepare('SELECT sid,body FROM bridge_history_v2').all().map(x=>({i:index(x.sid),terms:terms(x.body)}))
 const tasks=docs.flatMap((p,i)=>p.qas.map(x=>({i,id:x.id,text:x.question})))
 const results=[]
 const ask=async (a,text)=>{
  for(let attempt=1;attempt<=3;attempt++){
   const r=await a('find',text)
   if(!r.truncated)return r.hits.slice(0,5).map(h=>index(h.sid))
   assert.deepEqual(r.hits,[])
   console.error(JSON.stringify({question:hash(text),attempt,reason:r.evidence.reason}))
  }
  throw Error('repeated incomplete scan')
 }
 for(const {i,id,text} of tasks){
  const q=terms(text),ranks={}
  for(const method of Object.keys(q)){
   const tick=performance.now(),keys=[...q[method]]
   const scores=entries.map(d=>{
    const pool=d.terms[method],n=keys.filter(k=>pool.has(k)).length
    return {i:d.i,score:method==='character'?n/(pool.size+keys.length-n):n}
   })
   ranks[method]=scores.filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,5).map(x=>x.i)
   if(method==="bigram")ranks.bigramMs=performance.now()-tick
  }
  const t=performance.now()
  ranks.plugin=await ask(api,text)
  results.push({id,i,excluded:exclude.has(id),mixed:/[a-z]/i.test(text),ranks,ms:performance.now()-t})
 }
 db.close()
 const size=fs.statSync(filename).size
 db=new DatabaseSync(filename)
 const fresh=archive(db,null,{id:'live',header})
 for(const [j,{text}] of tasks.entries())assert.deepEqual(await ask(fresh,text),results[j].ranks.plugin)
 db.close()
 assert.equal(new Set(tasks.map(x=>x.id)).size,1190)
 console.log(JSON.stringify({results,writeMs,size,added:stat.added,skipped:stat.skipped,restarted:true}))
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
