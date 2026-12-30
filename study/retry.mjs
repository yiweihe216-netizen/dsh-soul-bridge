import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
const [base,src,split]=process.argv.slice(2)
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const bytes=fs.readFileSync(src)
assert.equal(hash(bytes),JSON.parse(fs.readFileSync(new URL('../retrieval/protocol.json',import.meta.url))).sha256)
const {archive}=await import(pathToFileURL(path.resolve(base,'package/src/bridge.js')))
const version=JSON.parse(fs.readFileSync(path.join(base,'package/package.json'))).version
const v=Number(version.split('.').at(-1))
const stops=new Set(('i me my myself you your we our they their it its this that these those a an the and or in to from of at as on with about for by is am was were be been being are do does did have has had can could may would should will what which how why where when who whom whose many much any some something tell please remember recall again know want mentioned said talked told asked previous conversation conversations last first most recent now currently before after during then than if so just one also there here like').split(' '))
const words=x=>new Set(x.toLowerCase().match(/[a-z0-9]+/g)||[])
const date=x=>Date.parse(x.replaceAll('/','-').replace(/ \(.+\) /,'T')+'Z')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'strict-')),file=path.join(tmp,'a.db')
try{
 for(const q of JSON.parse(bytes)){
  const id=q.question_id
  if((parseInt(hash(id).slice(0,2),16)%5===0?'dev':'holdout')!==split)continue
  const dates=q.haystack_dates.map(date),cut=date(q.question_date)
  assert.ok(dates.every(Number.isFinite)&&Number.isFinite(cut))
  const header={cwd:'/synthetic',agentPreset:'qq-girlfriend',chatKey:'private:111111',asOf:cut}
  const list=dates.map((createdAt,i)=>({header:{cwd:header.cwd,agentPreset:header.agentPreset,chatKey:header.chatKey,id:'s'+i,createdAt}})).filter(r=>r.header.createdAt<=cut)
  const query={listSessions:async()=>list,readSession:async sid=>{
   const i=Number(sid.slice(1));assert.ok(dates[i]<=cut)
   return {session:list.find(r=>r.header.id===sid).header,events:q.haystack_sessions[i].map(({role,content},seq)=>{
    const m={role,content:[{type:'text',text:content}]}
    return {seq,type:role+'/message',data:role==='user'?{...m,source:{kind:'user'}}:{message:m}}
   })}
  }}
  let db=new DatabaseSync(file)
  const start=performance.now(),api=archive(db,query,{id:'active',header})
  const stat=await api('apply',(await api('preview')).token)
  const writeMs=performance.now()-start
  const lookup=async fn=>{
   for(let attempt=1;attempt<=3;attempt++){
    const r=await fn('find',q.question)
    if(!r.truncated)return r
    assert.equal(r.evidence.usable,false)
    assert.deepEqual(r.hits,[])
    console.error(JSON.stringify({id,attempt,reason:r.evidence.reason}))
   }
   throw Error('repeated truncation '+id)
  }
  const t=performance.now(),raw=await lookup(api),findMs=performance.now()-t
  const index=h=>Number(h.sid.slice(1))
  const guesses={direct:raw.hits.map(index)}
  const records=db.prepare('SELECT sid,body FROM '+(v===37?'bridge_v1':'bridge_history_v2')).all()
  assert.equal(records.length,stat.added)
  const terms=[...words(q.question)]
  const df=new Map(terms.filter(w=>w.length>=3&&!stops.has(w)).map(k=>[k,0]))
  const candidates=records.map(r=>{
   const set=words(r.body),i=index(r)
   for(const k of df.keys())if(set.has(k))df.set(k,df.get(k)+1)
   return {i,n:terms.filter(w=>set.has(w)).length}
  })
  const recent=(a,b)=>dates[b.i]-dates[a.i]||b.i-a.i
  guesses.recent=candidates.sort(recent).map(r=>r.i)
  guesses.keyword=candidates.filter(r=>r.n).sort((a,b)=>b.n-a.n||recent(a,b)).map(r=>r.i)
  if(v===37){
   const key=[...df].filter(x=>x[1]).sort((a,b)=>a[1]-b[1])[0]?.[0]
   guesses.rare=key?(await api('find',key)).hits.map(index):[]
  }
  db.close()
  const size=fs.statSync(file).size
  db=new DatabaseSync(file)
  assert.deepEqual(await lookup(archive(db,null,{id:'active',header})),raw)
  db.close();fs.unlinkSync(file)
  // Labels and original IDs are consulted only after retrieval.
  const ids=q.haystack_session_ids
  const key=i=>ids.indexOf(ids[i])
  const gold=[...new Set(q.answer_session_ids.map(x=>ids.indexOf(x)))]
  const available=new Set(list.map(x=>key(Number(x.header.id.slice(1)))))
  const newest=Math.max(...dates.filter((_,i)=>gold.includes(key(i))))
  const latest=[...new Set(dates.flatMap((d,i)=>d===newest&&gold.includes(key(i))?[key(i)]:[]))]
  const ranks={}
  for(const [name,arr] of Object.entries(guesses)){
   assert.ok(arr.every(i=>dates[i]<=cut))
   ranks[name]=[...new Set(arr.map(key))].slice(0,5)
  }
  const turns=raw.hits.slice(0,5).map(x=>q.haystack_sessions[index(x)][x.seq]?.has_answer===true)
  console.log(JSON.stringify({id,group:id.replace(/_abs$/,''),abs:id.endsWith('_abs'),kind:q.question_type,gold,latest,reachable:gold.every(i=>available.has(i)),ranks,turns,decision:raw.evidence||null,added:stat.added,skipped:stat.skipped,findMs,writeMs,size}))
 }
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
