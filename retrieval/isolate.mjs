import {DatabaseSync} from 'node:sqlite'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const {archive}=await import(pathToFileURL(path.resolve(process.argv[2],'package/src/bridge.js')))
const db=new DatabaseSync(':memory:')
const row=(id,preset,chatKey)=>({id,cwd:'/synthetic',agentPreset:preset,chatKey})
const sample=[row('mine','qq-girlfriend','private:111111'),row('other','other','private:111111'),row('peer','qq-girlfriend','private:222222'),row('main',undefined,undefined)]
const query={listSessions:async()=>sample.map(header=>({header})),readSession:async id=>({session:sample.find(x=>x.id===id),events:[{type:'user/message',seq:1,data:{source:{kind:'user'},role:'user',content:[{type:'text',text:'synthetic archive '+id}]}}]})}
for(const r of sample){
 const api=archive(db,query,{header:{...r,id:'active'},id:'active'})
 await api('apply',(await api('preview')).token)
 const hits=(await api('find','synthetic')).hits.map(x=>x.sid)
 console.log(JSON.stringify({role:r.id,hits,leak:hits.filter(s=>s!==r.id).length}))
 if(process.argv[3]==='strict'&&(hits.length!==1||hits[0]!==r.id))process.exitCode=1
}
db.close()
