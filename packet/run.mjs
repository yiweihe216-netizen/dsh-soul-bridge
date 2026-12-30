import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {extract} from '../answers/extract.mjs'
import {archive as prior} from './qq44/package/src/bridge.js'
const [base,split,file,corpus]=process.argv.slice(2),{archive}=await import(pathToFileURL(base+'/package/src/bridge.js'))
const digest=x=>createHash('sha256').update(x).digest('hex')
const all=fs.readFileSync(corpus+'/frozen.jsonl','utf8').trim().split('\n').map(JSON.parse)
const header={cwd:'/synthetic',agentPreset:'qq-43',chatKey:'group:43'}
const scopes={own:header,undo:header,role:{...header,agentPreset:'qq-other'},cwd:{...header,cwd:'/foreign'},chat:{...header,chatKey:'private:77'}}
const output=[],key=[],resources=[]
async function prepare(h,engine){
 const db=new DatabaseSync(':memory:')
 const t=performance.now()
 for(const [name,head] of Object.entries(scopes)){
  const docs=h.docs.filter(d=>d.scope===name)
  if(!docs.length)continue
  const list=docs.map(d=>({header:{...head,id:d.sid,createdAt:d.t}}))
  const query={listSessions:async()=>list,readSession:async id=>{
   const {role='user',text}=docs.find(d=>d.sid===id)
   const m={role,content:[{type:'text',text}]}
   return {session:list.find(x=>x.header.id===id).header,events:[{type:role+'/message',seq:1,data:role==='user'?{...m,source:{kind:'user'}}:{message:m}}]}
  }}
  const api=engine(db,query,{header:head,id:'live'})
  const {added,batch}=await api('apply',(await api('preview')).token)
  assert.equal(added,docs.length)
  if(name==='undo')assert.equal((await api('undo',batch)).removed,1)
 }
 resources.push({fid:h.fid,version:engine===prior?44:45,write:performance.now()-t,bytes:db.prepare('pragma page_size').get().page_size*db.prepare('pragma page_count').get().page_count})
 assert.equal((await engine(db,null,{header})('audit')).errors,0)
 return db
}
for(const h of all.filter(x=>x.split===split)){
 const db=await prepare(h,archive),old=await prepare(h,prior)
 for(const x of h.tasks){
  const opts={header:{...header,asOf:x.cut}}
  const api=archive(db,null,opts),prev=prior(old,null,opts)
  const visible=h.docs.filter(d=>d.scope==='own'&&d.t!==null&&d.t<=x.cut)
  const oracle=visible.filter(d=>x.gold.includes(d.sid))
  assert.equal(oracle.length,x.gold.length)
  const arms=['empty','oracle','find','packet','review'].map(arm=>({arm,blind:digest(x.id+arm+'44027')})).sort((a,b)=>a.blind.localeCompare(b.blind))
  for(const {arm,blind} of arms){
   const t=performance.now()
   let manual=[],state=null,docs=[],cut=false,lookup=0,reason=null
   if(arm==='oracle')docs=oracle
   if(!['empty','oracle'].includes(arm)){
    const result=await (arm==='packet'?api:prev)(arm,x.q)
    lookup=performance.now()-t
    assert.equal(result.evidence?.allowPersonaWrite??result.allowPersonaWrite,false)
    cut=!!result.truncated;reason=result.reason??null
    if(cut)assert.equal(result.hits.length,0)
    if(arm==='packet'){
     assert.deepEqual(result.hits,[])
     assert.equal(result.allowAutomaticAnswer,false)
     state=[result.completeness,result.conflict,result.withdrawal]
     for(const r of result.manual){
      assert.ok(visible.some(v=>v.sid===r.sid&&v.t===r.stamp&&v.text.includes(r.excerpt)&&(v.role??'user')===r.role))
      manual.push([r.sid,r.status,r.stamp])
     }
     result.hits=result.parsedRefs.map(ref=>result.manual.find(r=>r.ref===ref))
    }
    if(arm==='find'){const stable=hits=>hits.map(({batch,...row})=>row);assert.deepEqual(stable((await api('find',x.q)).hits),stable(result.hits))}
    docs=result.hits.slice(0,5).map(y=>({sid:y.sid,t:y.stamp,text:y.excerpt}))
   }
   const input=docs.slice(0,5).map(({sid,t,text})=>({sid,t,text:text.slice(0,480)}))
   const out=extract(x.q,input),ms=performance.now()-t
   assert.ok(input.every(d=>visible.some(v=>v.sid===d.sid&&v.t===d.t&&v.text.includes(d.text))))
   assert.ok(out.cites.length<=5&&out.cites.every(id=>input.some(v=>v.sid===id))&&(out.value?.length??0)<=80)
   output.push({blind,id:x.id,value:out.value,cites:out.cites,cut})
   key.push({blind,arm,ids:input.map(d=>d.sid),lookup,ms,reason,manual,state})
  }
  assert.deepEqual((await api('assess',x.q)).hits,[])
 }
 db.close();old.close()
}
for(const [suffix,data] of [['blind',output],['key',key]])fs.writeFileSync(file+'.'+suffix+'.jsonl',data.sort((a,b)=>a.blind.localeCompare(b.blind)).map(x=>JSON.stringify(x)).join('\n')+'\n')
fs.writeFileSync(file+'.cost.json',JSON.stringify({resources,maxRSS:process.resourceUsage().maxRSS}))
