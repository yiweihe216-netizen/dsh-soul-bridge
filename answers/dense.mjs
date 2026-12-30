import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
const root=process.argv[2],{archive}=await import(pathToFileURL(root+'/package/src/bridge.js'))
const dir=fs.mkdtempSync(os.tmpdir()+'/dense42-'),file=dir+'/db'
const db=new DatabaseSync(file),header={cwd:'/synthetic',agentPreset:'qq-42',chatKey:'group:42'}
try{
 const list=Array.from({length:12001},(_,i)=>({header:{...header,id:String(i),createdAt:i+1}}))
 const query={listSessions:async()=>list,readSession:async id=>({session:list[id].header,events:[{seq:1,type:'user/message',data:{role:'user',source:{kind:'user'},content:[{type:'text',text:'办公地点 资料 PX-'+id+' 在杭州'}]}}]})}
 const api=archive(db,query,{header,id:'live'})
 const t=performance.now()
 const {added,batch}=await api('apply',(await api('preview')).token)
 const writeMs=performance.now()-t
 assert.equal(added,12001)
 const results=[]
 for(const q of ['PX-17 的办公地点在哪里？','办公地点在哪里？','PX-17 PX-19 的办公地点在哪里？']){
  const start=performance.now(),x=await api('find',q)
  results.push({q,ms:performance.now()-start,cut:x.truncated,reason:x.reason,hits:x.hits.map(y=>y.sid)})
  if(x.truncated)assert.equal(x.hits.length,0)
 }
 const bytes=fs.statSync(file).size
 const before=db.prepare('SELECT count(*) n FROM bridge_post41').get().n
 assert.equal((await api('undo',batch)).removed,12001)
 assert.equal((await api('audit')).errors,0)
 console.log(JSON.stringify({added,before,bytes,writeMs,results}))
}finally{db.close();fs.rmSync(dir,{recursive:true,force:true})}
