import test from 'node:test'
import assert from 'node:assert/strict'
import {mock} from './gate/mock.mjs'
import {apply,applyLocal46} from './package/index.js'
import {execFileSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const h={agentPreset:'qq-demo',chatKey:'private:42',cwd:'/synthetic'}
const q='PX-140 的办公地点？'
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gate-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const database=path.join(dir,'db'),commands=new Map(),tools=new Map(),services=new Map()
 const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:c=>{commands.set(c.name,c);return ()=>commands.delete(c.name)}}}
 const config={profile:'synthetic-qq',database,mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
 const header={...h,id:'s',createdAt:12}
 let body='PX-140 的办公地点是无锡。'
 const local=mock({listSessions:async()=>[{header}],readSession:async()=>({session:header,events:[{type:'user/message',seq:1,data:{role:'user',source:{kind:'user'},content:[{type:'text',text:body}]}}]})})
 const boot=()=>applyLocal46(ctx,config,local.adapter)
 const save=async()=>local.call(h,'apply '+(await local.call(h,'preview')).token)
 async function issue(){
  const ticket=local.issue(h,'packet',q)
  assert.equal(await local.send(ticket),true)
  return [ticket,local.offers.pop()]
 }
 return {local,boot,ctx,config,commands,tools,issue,save,database,correct(){body='PX-140 的办公地点是淮安。'}}
}
test('unconfigured plugin refuses forged context and config, failed mount cleans up',async t=>{
 const {ctx,config,commands,tools,local,boot}=setup(t)
 assert.throws(()=>applyLocal46(ctx,config,{}))
 const plugin=apply(ctx,{...config,host:local.adapter})
 try{
  assert.equal('store' in ctx.get('dshSoulBridge'),false)
  const fake={agent:{session:{id:'live',header:h}},rawInput:'packet '+q,verified:true,destination:'private-local'}
  assert.equal((await commands.get('past').handler(fake)).kind,'error')
  for(const name of ['past_search','past_migrate'])assert.equal((await tools.get(name).execute(fake,fake)).text,'历史操作仅允许通过可信的本地人工界面')
  assert.equal(local.seen.length,0)
 }finally{await plugin.stop()}
 assert.throws(()=>applyLocal46(ctx,config,{...local.adapter,mount(){throw Error('failed mount')}}))
 await boot().stop()
})
test('one use, scope changes, forgery, cutoff, correction, reboot and withdrawal',async t=>{
 const {boot,local,issue,save,correct,database}=setup(t)
 let p=boot()
 try{
  await save()
  assert.equal(await local.send({...local.grant(local.issue(h,'packet',q))}),false)
  assert.equal(await local.send(local.issue(h,'packet',q),{scope:h}),false)
  for(const patch of [{verified:false},{localHuman:false},{destination:'chat'},{destination:'model'},{destination:'log'},{cwd:''},{agentPreset:null},{chatKey:' '},{asOf:-1}])
   assert.equal(await local.send(local.issue(h,'packet',q,patch)),false)
  for(const field of ['agentPreset','cwd','chatKey','principal','id','epoch','arg','op','asOf']){
   const [ticket,open]=await issue()
   local.grant(ticket)[field]=field==='asOf'?3:'foreign'
   assert.equal(open(),false)
  }
  assert.equal(local.seen.length,0)
  assert.deepEqual((await local.call({...h,asOf:11},'packet '+q)).manual,[])
  const [t1,show]=await issue()
  assert.equal(show(),true);assert.equal(show(),false);assert.equal(await local.send(t1),false)
  assert.match(local.seen.pop().manual[0].excerpt,/无锡/)
  const [,old]=await issue()
  correct();const {batch}=await save()
  assert.equal(old(),false)
  assert.match((await local.call(h,'packet '+q)).manual[0].excerpt,/淮安/)
  const [t2,reboot]=await issue()
  await p.stop();p=boot()
  assert.equal(reboot(),false);assert.equal(await local.send(t2),false)
  const [,stale]=await issue()
  execFileSync(process.execPath,['--input-type=module','-e',`
   import {archive} from './package/src/bridge.js'
   import {DatabaseSync} from 'node:sqlite'
   const db=new DatabaseSync(process.argv[1])
   if((await archive(db,null,{header:${JSON.stringify(h)}})('undo',process.argv[2])).removed!==1)throw Error()
   db.close()`,database,batch],{cwd:import.meta.dirname})
  assert.equal(stale(),false)
  assert.deepEqual((await local.call(h,'packet '+q)).manual,[])
  const [,late]=await issue()
  const now=process.hrtime.bigint
  try{process.hrtime.bigint=()=>now()+31000000000n;assert.equal(late(),false)}finally{process.hrtime.bigint=now}
  assert.equal(local.seen.length,0)
 }finally{await p.stop()}
})
test('competing connection cannot commit during display, change during preview invalidates apply',async t=>{
 const {boot,local,issue,save,database}=setup(t)
 const p=boot()
 try{
  await save()
  const [,show]=await issue()
  const reader=new DatabaseSync(database)
  let busy=false
  local.adapter.display=()=>{try{reader.exec('BEGIN IMMEDIATE; ROLLBACK')}catch(e){busy=/locked/.test(e.message)}return true}
  assert.equal(show(),true);assert.equal(busy,true);reader.close()
  local.adapter.display=(t,s)=>{local.seen.push(JSON.parse(s));return true}
  const token=(await local.call(h,'preview')).token
  const read=local.adapter.sessionQuery.readSession
  local.adapter.sessionQuery.readSession=async id=>{local.rotate();return read(id)}
  assert.equal(await local.send(local.issue(h,'apply',token)),false)
 }finally{await p.stop()}
})
