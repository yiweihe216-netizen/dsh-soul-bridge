import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
const [base,source,split]=process.argv.slice(2)
const cfg=JSON.parse(fs.readFileSync(new URL('protocol.json',import.meta.url)))
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const input=fs.readFileSync(source)
assert.equal(hash(input),cfg.sha256)
const data=JSON.parse(input)
const {archive}=await import(pathToFileURL(path.resolve(base,'package/src/bridge.js')))
const version=JSON.parse(fs.readFileSync(path.resolve(base,'package/package.json'))).version
const isNew=version!=='5.0.0-qq.37'
const time=s=>Date.parse(s.replaceAll('/','-').replace(/ \(.+\) /,'T')+'Z')
const words=s=>new Set(s.toLowerCase().match(/[a-z0-9]+/g)||[])
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'lme-'))
const file=path.join(tmp,'test.db')
const unique=xs=>[...new Set(xs)].slice(0,5)
try{
 for(const q of data){
  const id=q.question_id
  if((parseInt(hash(id).slice(0,2),16)%5===0?'dev':'holdout')!==split)continue
  const dates=q.haystack_dates.map(time),cut=time(q.question_date),ids=q.haystack_session_ids
  assert.ok(dates.every(Number.isFinite)&&Number.isFinite(cut))
  const index=sid=>Number(sid.slice(1))
  const header={cwd:'/synthetic',agentPreset:'qq-girlfriend',chatKey:'private:111111'}
  const list=dates.map((createdAt,i)=>({header:{...header,id:'s'+i,createdAt}}))
  const query={listSessions:async()=>list,readSession:async sid=>{
   const i=index(sid)
   return {session:list[i].header,events:q.haystack_sessions[i].map(({role,content},seq)=>{
    const m={role,content:[{type:'text',text:content}]}
    return {seq,type:role+'/message',data:role==='user'?{...m,source:{kind:'user'}}:{message:m}}
   })}
  }}
  let db=new DatabaseSync(file)
  const start=performance.now()
  const api=archive(db,query,{id:'active',header})
  const preview=await api('preview')
  const stat=await api('apply',preview.token)
  const writeMs=performance.now()-start
  const timed=async fn=>{const t=performance.now(),r=await fn();return [r,performance.now()-t]}
  const ask=async a=>(await a('find',q.question)).hits.map(h=>index(h.sid))
  const [hits,findMs]=await timed(()=>ask(api))
  const candidates=db.prepare('SELECT sid,body FROM '+(isNew?'bridge_history_v2':'bridge_v1')).all()
  assert.equal(candidates.length,stat.total)
  const [recent,dateMs]=await timed(()=>unique(candidates.map(r=>index(r.sid)).sort((a,b)=>dates[b]-dates[a]||b-a)))
  const [keyword,keyMs]=await timed(()=>{
   const terms=words(q.question)
   return unique(candidates.map(r=>{
    const tokens=words(r.body)
    return {i:index(r.sid),n:[...terms].filter(t=>tokens.has(t)).length}
   }).filter(r=>r.n).sort((a,b)=>b.n-a.n||dates[b.i]-dates[a.i]||b.i-a.i).map(r=>r.i))
  })
  db.close()
  const bytes=fs.statSync(file).size
  db=new DatabaseSync(file)
  const reopened=archive(db,null,{id:'active',header})
  assert.deepEqual(await ask(reopened),hits)
  const strict=isNew?await ask(archive(db,null,{id:'active',header:{...header,asOf:cut}})):null
  if(strict)assert.ok(strict.every(i=>dates[i]<=cut))
  db.close()
  fs.unlinkSync(file)
  const labels=uniqueMap(ids)
  function uniqueMap(a){return a.map(x=>a.indexOf(x))}
  const gold=[...new Set(q.answer_session_ids.map(x=>ids.indexOf(x)))]
  const abs=id.endsWith('_abs')
  if(!abs)assert.ok(gold.length&&gold.every(i=>i>=0))
  const newest=gold.filter(i=>dates[i]===Math.max(...gold.map(x=>dates[x])))
  const scores={}
  for(const [method,arr] of Object.entries({recent,keyword,plugin:unique(hits),...(strict?{strict:unique(strict)}:{})})){
   const ranked=unique(arr.map(i=>labels[i]))
   const count=ranked.filter(i=>gold.includes(i)).length
   scores[method]={ranked,empty:!ranked.length,future:arr.some(i=>dates[i]>cut),...abs?{}:{h1:ranked.slice(0,1).some(i=>gold.includes(i)),h3:ranked.slice(0,3).some(i=>gold.includes(i)),h5:count>0,recall:count/gold.length,all:count===gold.length,latest1:newest.includes(ranked[0]),latest5:ranked.some(i=>newest.includes(i))}}
  }
  console.log(JSON.stringify({version,id,type:abs?'abstention':q.question_type,split,gold,newest,sessionCount:ids.length,duplicates:ids.length-new Set(ids).size,future:dates.some(d=>d>cut),futureGold:gold.some(i=>dates[i]>cut),skipped:stat.skipped,added:stat.added,bytes,writeMs,findMs,dateMs,keyMs,scores}))
 }
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
