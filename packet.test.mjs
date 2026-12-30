import {archive} from './package/src/bridge.js'
import {archive as prior} from './packet/qq44/package/src/bridge.js'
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
import {execFileSync} from 'node:child_process'
test('manual evidence requires stable host binding and rejects listing spoof',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close())
 await add(db,'id',1,link);await add(db,'a',2,place)
 for(const key of ['cwd','agentPreset','chatKey']){
  const header={...h},call=archive(db,null,{header})
  header[key]='foreign'
  await assert.rejects(call('packet',q))
  assert.deepEqual((await archive(db,null,{header})('packet',q)).manual,[])
  delete header[key]
  await assert.rejects(async()=>archive(db,null,{header})('packet',q))
  const row={...h,id:'evil',createdAt:3}
  const fake={listSessions:async()=>[{header:row}],readSession:async()=>({session:{...row,[key]:'fake'},events:[]})}
  await assert.rejects(archive(db,fake,{header:h})('preview'),/范围/)
 }
 const call=archive(db,null,{header:h})
 assert.equal((await call('packet',q)).parsedRefs.length,2)
 await add(db,'b',5,'PX-01 办公地点另行通知。')
 const r=await call('packet',q)
 assert.deepEqual(r.parsedRefs,[])
 assert.equal(r.manual[0].status,'unparsed')
 assert.equal(r.manual[1].status,'historical_unconfirmed')
 assert.deepEqual((await call('assess',q)).hits,[])
})
test('QQ44 file migration, second process withdrawal, cold read and backup rollback',async t=>{
 const dir=fs.mkdtempSync(os.tmpdir()+'/pkt-'),file=dir+'/db'
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 let db=new DatabaseSync(file)
 await add(db,'a',1,place,h,prior)
 const {batch}=await add(db,'b',2,'PX-01 的办公地点是金华。',h,prior)
 db.close();fs.copyFileSync(file,file+'.bak')
 db=new DatabaseSync(file)
 const read=()=>archive(db,null,{header:h})('packet','PX-01 的办公地点？')
 assert.equal((await read()).manual[0].sid,'b')
 execFileSync(process.execPath,['--input-type=module','-e',`
 import {DatabaseSync} from 'node:sqlite'
 import {archive} from './package/src/bridge.js'
 const db=new DatabaseSync(process.argv[1])
 if((await archive(db,null,{header:${JSON.stringify(h)}})('undo',process.argv[2])).removed!==1)throw Error()
 db.close()`,file,batch],{cwd:import.meta.dirname})
 for(let i=0;i<2;i++){
  const r=await read()
  assert.equal(r.withdrawal,'marker_seen')
  assert.equal(r.reason,'withdrawn')
  assert.deepEqual(r.manual.map(x=>x.sid),['a'])
  assert.deepEqual(r.parsedRefs,[])
  db.close();db=new DatabaseSync(i?file+'.bak':file)
 }
 assert.equal((await prior(db,null,{header:h})('review','PX-01 的办公地点？')).hits[0].sid,'b')
 db.close()
})
