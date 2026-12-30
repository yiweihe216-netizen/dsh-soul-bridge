import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const {apply,applyTasks}=await import('dsh-soul-bridge')
const input=JSON.parse(fs.readFileSync(new URL('inputs.json',import.meta.url)))
const grade=data=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('judge.mjs',import.meta.url))],{input:JSON.stringify(data)}))
let port,preset='qq-a',grant='audit-local',changed=false,now=Date.now
const receipts=new Map(),services=new Map(),tools=new Map()
const host={mount(fn){port=fn;return ()=>{port=null}},
 current:()=>({principal:'demo',incarnation:'one',cwd:process.cwd(),chatKey:'private:1',preset,grant,until:Date.now()+60000}),
 source:id=>({version:changed?'v2':'v1',rows:input[id.split('_')[0]]}),
 receipt:id=>receipts.get(preset+id)}
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:()=>()=>{}}}
const config={profile:'synthetic',database:process.cwd()+'/local.db',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
let p=apply(ctx,{...config,taskHost:host})
assert.ok(!port);await p.stop()
p=applyTasks(ctx,config,host)
const bridge=services.get('dshSoulBridge')
assert.equal('store' in bridge,false);assert.equal(typeof bridge.flush,'function')
for(const r of ['qq-a','qq-b'])bridge.roles.put(r,{persona:'stable'})
assert.equal(port('queue','next1',{grant:'all'}),null)
assert.equal(port('grade','next1'),null)
assert.equal(port('queue','next1_cancel'),true)
assert.ok(port('cancel','next1_cancel'));assert.equal(port('tick','next1_cancel'),null)
port('queue','next1_time')
try{Date.now=()=>now()+31000;assert.equal(port('tick','next1_time'),null)}finally{Date.now=now}
function produce(id){
 assert.ok(port('queue',id));assert.ok(port('tick',id));assert.equal(port('tick',id),null)
 const output=port('read',id);assert.ok(output);return output
}
for(const key of ['train1','train2']){
 const output=produce(key)
 assert.equal(port('learn',key),null)
 const [receipt]=grade([{key,output}])
 assert.equal(receipt.reason,'duplicate-origin')
 receipts.set(preset+key,receipt);assert.ok(port('learn',key))
}
port('queue','next1_resume')
const old=port
await p.stop();assert.equal(old('read','next1_resume'),null)
p=applyTasks(ctx,config,host)
try{
 grant='off';assert.equal(port('tick','next1_resume'),null);grant='audit-local'
 assert.ok(port('tick','next1_resume'))
 assert.deepEqual(port('read','next1_resume'),{A:'unconfirmed'})
 const arms=['trained','control','withdrawn'],rows=[]
 for(const arm of arms){
  preset=arm==='control'?'qq-b':'qq-a'
  if(arm==='withdrawn'){
   receipts.delete('qq-atrain1')
   assert.equal(port('read','next1_resume'),null)
  }
  for(const key of Object.keys(input).filter(k=>k.startsWith('next')))
   rows.push({arm,key,output:produce(key+'_'+arm)})
 }
 const blind=rows.map((_,i)=>rows[(i*7+3)%18])
 const scores=grade(blind.map(({key,output})=>({key,output})))
 blind.forEach((r,i)=>r.pass=scores[i])
 const results=arms.map(a=>rows.filter(r=>r.arm===a).map(r=>Number(r.pass)))
 assert.deepEqual(results[1],results[2])
 assert.ok(results[0].every(Boolean)&&results[1].filter(x=>!x).length>=2)
 changed=true;assert.equal(port('read','next1_withdrawn'),null)
 changed=false
 for(let n=0;n<3;n++)produce('next1_fill'+n)
 assert.ok(port('queue','next1_cap'));assert.equal(port('tick','next1_cap'),null)
 assert.equal(services.get('dshSoulBridge').roles.get('qq-a').persona,'stable')
 assert.ok(![...tools.keys()].some(k=>k.includes('taskAudit')))
 console.log(JSON.stringify({arms,results,rows},null,2))
}finally{await p.stop()}
