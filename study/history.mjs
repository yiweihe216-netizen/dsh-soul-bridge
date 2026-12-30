import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const {archive}=await import(pathToFileURL(process.argv[2]+'/package/src/bridge.js'))
const header={cwd:'/offline',agentPreset:'qq-test',chatKey:'group:1'}
for(const x of fs.readFileSync('study/held.jsonl','utf8').trim().split('\n').map(JSON.parse)){
 const db=new DatabaseSync(':memory:')
 const list=x.docs.map((_,i)=>({header:{...header,id:String(i),createdAt:i+1}}))
 const query={listSessions:async()=>list,readSession:async id=>({session:list[id].header,events:[{type:'user/message',seq:0,data:{role:'user',source:{kind:'user'},content:[{type:'text',text:x.docs[id]}]}}]})}
 const api=archive(db,query,{header:{...header,asOf:x.t},id:'live'})
 const {batch}=await api('apply',(await api('preview')).token)
 const ranks=(await api('find',x.q)).hits.slice(0,5).map(h=>Number(h.sid))
 assert.ok(ranks.every(i=>i<x.t))
 const result=await api('assess',x.q)
 assert.equal(result.evidence.allowPersonaWrite,false)
 assert.equal((await archive(db,null,{header:{...header,agentPreset:'qq-other'}})('find',x.q)).hits.length,0)
 await api('undo',batch)
 assert.equal((await api('find',x.q)).hits.length,0)
 console.log(JSON.stringify({n:x.n,typ:x.typ,g:x.g,ranks,released:result.hits.length}))
 db.close()
}
