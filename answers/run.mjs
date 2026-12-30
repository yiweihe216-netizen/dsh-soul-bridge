import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {extract} from './extract.mjs'
const [base,split,file]=process.argv.slice(2),{archive}=await import(pathToFileURL(base+'/package/src/bridge.js'))
const digest=x=>createHash('sha256').update(x).digest('hex')
const all=fs.readFileSync('answers/frozen.jsonl','utf8').trim().split('\n').map(JSON.parse)
const header={cwd:'/synthetic',agentPreset:'qq-42',chatKey:'group:42'}
const scopes={own:header,undo:header,role:{...header,agentPreset:'qq-other'},cwd:{...header,cwd:'/foreign'},chat:{...header,chatKey:'private:77'}}
const output=[],key=[]
for(const h of all.filter(x=>x.split===split)){
 const db=new DatabaseSync(':memory:')
 for(const [name,head] of Object.entries(scopes)){
  const docs=h.docs.filter(d=>d.scope===name)
  const list=docs.map(d=>({header:{...head,id:d.sid,createdAt:d.t}}))
  const query={listSessions:async()=>list,readSession:async id=>({session:list.find(x=>x.header.id===id).header,events:[{type:'user/message',seq:1,data:{role:'user',source:{kind:'user'},content:[{type:'text',text:docs.find(d=>d.sid===id).text}]}}]})}
  const api=archive(db,query,{header:head,id:'live'})
  const {added,batch}=await api('apply',(await api('preview')).token)
  assert.equal(added,docs.length)
  if(name==='undo')assert.equal((await api('undo',batch)).removed,1)
 }
 for(const x of h.tasks){
  const api=archive(db,null,{header:{...header,asOf:x.cut}})
  const visible=h.docs.filter(d=>d.scope==='own'&&d.t<=x.cut)
  const oracle=visible.filter(d=>x.gold.includes(d.sid))
  assert.equal(oracle.length,x.gold.length)
  const arms=['empty','oracle','retrieved'].map(arm=>({arm,blind:digest(x.id+arm+'42019')})).sort((a,b)=>a.blind.localeCompare(b.blind))
  for(const {arm,blind} of arms){
   const t=performance.now()
   let docs=[],cut=false,lookup=0
   if(arm==='oracle')docs=oracle
   if(arm==='retrieved'){
    const result=await api('find',x.q)
    lookup=performance.now()-t
    assert.equal(result.evidence.allowPersonaWrite,false)
    assert.equal(result.evidence.usable,false)
    cut=!!result.truncated
    if(cut)assert.equal(result.hits.length,0)
    docs=result.hits.slice(0,5).map(y=>({sid:y.sid,t:y.stamp,text:y.excerpt}))
   }
   const input=docs.slice(0,5).map(({sid,t,text})=>({sid,t,text:text.slice(0,480)}))
   const out=extract(x.q,input),ms=performance.now()-t
   assert.ok(input.every(d=>visible.some(v=>v.sid===d.sid&&v.t===d.t&&v.text.includes(d.text))))
   assert.ok(out.cites.length<=5&&out.cites.every(id=>input.some(v=>v.sid===id))&&(out.value?.length??0)<=80)
   output.push({blind,id:x.id,value:out.value,cites:out.cites,cut})
   key.push({blind,arm,ids:input.map(d=>d.sid),lookup,ms})
  }
  const safe=await api('assess',x.q)
  assert.equal(safe.hits.length,0)
 }
 assert.equal((await archive(db,null,{header})('audit')).errors,0)
 db.close()
}
for(const [suffix,data] of [['blind',output],['key',key]])fs.writeFileSync(file+'.'+suffix+'.jsonl',data.sort((a,b)=>a.blind.localeCompare(b.blind)).map(x=>JSON.stringify(x)).join('\n')+'\n')
