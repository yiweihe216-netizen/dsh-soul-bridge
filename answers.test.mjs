import assert from 'node:assert/strict'
import test from 'node:test'
import {extract} from './answers/extract.mjs'
import {archive} from './package/src/bridge.js'
import {DatabaseSync} from 'node:sqlite'
test('proxy exact identity, time ordering, conflict refusal, unsupported language stays unsupported',()=>{
 const q='PX-17 的办公地点在哪里？'
 const a={sid:'a',t:1,text:'PX-17 的办公地点是南京。'}
 const b={sid:'b',t:2,text:'PX-17 的办公地点是上海。'}
 assert.deepEqual(extract(q,[b,a]),{value:'上海',cites:['b']})
 for(const z of [[],[a,{...b,t:1}],[{...b,text:'PX-170 的办公地点是上海。'}],[{...b,text:'PX-17 现在搬到上海办公。'}]])assert.equal(extract(q,z).value,null)
})
test('selective required ID survives dense terms, limits and withdrawal still hold',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close())
 const header={cwd:'/synthetic',agentPreset:'qq-test',chatKey:'group:42'}
 const api=archive(db,null,{header})
 const row={...header,id:'seed',createdAt:1}
 const imp=archive(db,{listSessions:async()=>[{header:row}],readSession:async()=>({session:row,events:[{type:'user/message',seq:1,data:{role:'user',source:{kind:'user'},content:[{type:'text',text:'办公地点 PX-17 在南京'}]}}]})},{header})
 const {batch}=await imp('apply',(await imp('preview')).token)
 db.exec("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<12000) INSERT INTO bridge_history_v2 SELECT scope,'k'||i,'s'||i,1,role,'办公地点 PX-170 在上海',batch,stamp+1 FROM bridge_history_v2,n")
 await api('reindex')
 const q='PX-17 的办公地点在哪里？'
 assert.deepEqual((await api('find',q)).hits.map(x=>x.sid),['seed'])
 assert.deepEqual((await api('assess',q)).hits,[])
 assert.equal((await api('find','办公地点在哪里？')).reason,'posting_limit')
 assert.deepEqual((await api('find','PX-17 PX-170 的办公地点在哪里？')).hits,[])
 assert.equal((await api('undo',batch)).removed,12001)
 assert.deepEqual((await api('find',q)).hits,[])
 assert.equal((await api('audit')).errors,0)
})
