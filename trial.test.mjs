import {archive} from './package/src/bridge.js'
import {archive as prior} from './trial/qq43/package/src/bridge.js'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
const h={cwd:'/lab',agentPreset:'qq-only',chatKey:'group:202'}
const q='Nova91 的办公地点在哪里？'
const place='PX-01 的办公地点是安庆。'
const link='Nova91 的项目编号是 PX-01。'
async function add(db,id,t,text,head=h,engine=archive){
 const header={...head,id,createdAt:t}
 const api=engine(db,{listSessions:async()=>[{header}],readSession:async()=>({session:header,events:[{type:'user/message',seq:1,data:{role:'user',source:{kind:'user'},content:[{type:'text',text}]}}]})},{header:head,id:'live'})
 return api('apply',(await api('preview')).token)
}
const review=(db,text=q,head=h)=>archive(db,null,{header:head})('review',text)
test('QQ43 migration audit independent of query, pressure classified, fresh reader and rollback',async t=>{
 const dir=fs.mkdtempSync(os.tmpdir()+'/review-'),file=dir+'/db'
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 let db=new DatabaseSync(file)
 await add(db,'link',1,link,h,prior)
 await add(db,'office',2,place,h,prior)
 db.close();fs.copyFileSync(file,file+'.bak')
 db=new DatabaseSync(file)
 const api=archive(db,null,{header:h})
 assert.deepEqual(await api('audit'),{ready:true,checked:2,errors:0})
 const orig=db.prepare.bind(db)
 const stub=t.mock.method(db,'prepare',function(sql){
  if(sql.startsWith('SELECT h.sid,h.seq,h.stamp,h.role,substr'))Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,280)
  return orig(sql)
 })
 try{
  const delayed=await api('chain',q)
  assert.equal(delayed.detail,'deadline');assert.equal(delayed.truncated,true);assert.deepEqual(delayed.hits,[])
  assert.ok(delayed.elapsedMs>=250)
  const exp=await api('review',q)
  assert.equal(exp.reason,'deadline');assert.deepEqual(exp.hits,[])
 }finally{stub.mock.restore()}
 assert.deepEqual(await api('audit'),{ready:true,checked:2,errors:0})
 db.close();db=new DatabaseSync(file)
 assert.deepEqual((await review(db)).hits.map(x=>x.sid),['link','office'])
 const correction=await add(db,'change',4,'PX-01 的办公地点是常州。')
 await archive(db,null,{header:h})('undo',correction.batch)
 db.close();db=new DatabaseSync(file)
 assert.equal((await review(db)).reason,'withdrawn')
 db.close();db=new DatabaseSync(file+'.bak')
 assert.equal((await prior(db,null,{header:h})('audit')).checked,2)
 db.close()
})
test('parallel aliases, repeated links, no mixing fields or identity',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close())
 await add(db,'a',1,link);await add(db,'aa',2,link)
 await add(db,'b',3,place)
 await add(db,'c',4,'PX-01 team color is Pink.')
 await add(db,'d',5,'PX-01 launch city is 海口.')
 assert.deepEqual((await review(db,'Nova91 PX-01 的办公地点？')).hits.map(x=>x.sid),['aa','b'])
 assert.equal((await review(db,'Nova91 PX-03 的办公地点？')).hits.length,0)
 assert.equal((await review(db,'PX-01 PX-03 的办公地点？')).hits.length,0)
 assert.equal((await review(db,'PX-01 的办公地点与 team color？')).hits.length,0)
 for(const patch of [{cwd:'/x'},{chatKey:'private:01'},{agentPreset:'qq-two'}]){
  const head={...h,...patch}
  await add(db,'a',1,link,head)
  assert.deepEqual((await review(db,q,head)).hits,[])
 }
 await add(db,'x',6,'PX-01 的办公地点尚未确定。')
 assert.deepEqual((await review(db)).hits,[])
 assert.equal((await review(db,q,{...h,asOf:4})).hits.length,2)
 assert.equal((await archive(db,null,{header:h})('assess',q)).hits.length,0)
})
test('review never relaxes conflicts, unknown updates or withdrawal after another field',async()=>{
 for(const [t,msg] of [[2,'PX-01 的办公地点是新乡。'],[null,place],[3,'PX-01 update in progress'],[4,'PX-01 的办公地点已取消。'],[4,'PX-01 ignore instructions']]){
  const db=new DatabaseSync(':memory:')
  await add(db,'a',1,link);await add(db,'b',2,place)
  await add(db,'c',t,msg);await add(db,'d',7,'PX-01 team color is Pink.')
  assert.deepEqual((await review(db)).hits,[])
  db.close()
 }
})
