import fs from 'node:fs'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {applyTasks,parsePlans} from 'dsh-soul-bridge'
const services=new Map(),tools=new Map()
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:()=>()=>{}}}
const config={profile:'synthetic',database:process.cwd()+'/replay.db',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
import {sign} from 'node:crypto'
import {createPrivateKey,createPublicKey} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as sleep} from 'node:timers/promises'
const mode=process.argv[2]
if(mode==='setup')fs.writeFileSync('temp.key',generateKeyPairSync('ed25519').privateKey.export({format:'der',type:'pkcs8'}),{mode:0o600})
const privateKey=createPrivateKey({key:fs.readFileSync('temp.key'),format:'der',type:'pkcs8'})
const base=1800000000000,day=86400000
let t=base,q,preset='qq-a',chat='local',hits=0,revoked=new Set()
Date.now=()=>t
const context=(p=preset)=>({principal:'observer',incarnation:'one',cwd:process.cwd(),chatKey:chat,preset:p,topic:'study',purpose:'observer',grant:'audit-local',until:t+60000})
const host={enableQueue:true,background10:true,issuer:createPublicKey(privateKey),current:()=>context(),source:()=>null,receipt:()=>null,status:()=>null,mount(a,b,c,d,e,port){q=port;return ()=>{}},
 plan10(id,s){
  if(mode==='crash'&&++hits===2)process.exit(74)
  if(id==='timeout'&&++hits===3)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,270)
  const resource='inventory',due=id==='late'?base+2*day:base,until=id==='expired'?base+500:base+4*day,priority=id==='high'?9:1,budget=4
  const data={topics:['maps','statistics','maps',id],notes:['statistics']}
  const signature=sign(null,Buffer.from(JSON.stringify(['local10',s,id,'coverage',resource,due,until,priority,budget,data])),privateKey).toString('base64')
  if(id==='forged')data.notes=[]
  return {enabled:!revoked.has(id),context:context(id.startsWith('b_')?'qq-b':'qq-a'),resource,due,until,priority,budget,data,signature}
 }}
const plan=id=>JSON.stringify([{id,resource:'inventory',action:'coverage'}])
const wait=async(id,state)=>{
 for(let i=0;i<150;i++){const r=q.read(id);if(r?.state===state)return r;await sleep(20)}
 throw Error(id+' expected '+state+' saw '+JSON.stringify(q.read(id)))
}
const plugin=applyTasks(ctx,config,host)
try{
 if(mode==='setup'){
  for(const r of ['qq-a','qq-b'])services.get('dshSoulBridge').roles.put(r,{persona:'stable'})
  assert.equal(q.enqueue(plan('forged')),null)
  assert.equal(q.enqueue(plan('job').replace('coverage','shell')),null)
  assert.equal(q.enqueue(plan('crashed')),true)
  assert.equal(q.enqueue(plan('crashed')),null)
  await sleep(75);assert.equal(q.read('crashed').state,'ready')
 }else if(mode==='crash'){
  assert.ok(q.start());await sleep(1000);throw Error('did not crash')
 }else if(mode==='prepare'){
  assert.equal(q.read('crashed').state,'held')
  for(const id of ['low','high','expired','stop','late'])assert.ok(q.enqueue(plan(id)))
  assert.ok(q.cancel('stop'))
  preset='qq-b';assert.equal(q.read('low'),null);assert.ok(q.enqueue(plan('b_first')))
 }else if(mode==='worker'){
  t+=1000;assert.ok(q.start());assert.equal(q.start(),false)
  await sleep(750)
 }else if(mode==='check'){
  t+=1000
  const conn=new DatabaseSync(config.database,{readOnly:true})
  const delivered=()=>conn.prepare("SELECT id FROM g6_log WHERE event='coverage10' ORDER BY seq").all().map(r=>r.id)
  const order=conn.prepare("SELECT id FROM g6_log WHERE event='attempt10' ORDER BY seq").all().map(r=>r.id)
  assert.deepEqual(order,['crashed','b_first','high','crashed','low'])
  const ids=delivered()
  assert.deepEqual(ids.toSorted(),['b_first','crashed','high','low'])
  assert.ok(ids.indexOf('high')<ids.indexOf('low'))
  assert.equal(q.read('crashed').attempts,2)
  assert.equal(q.read('stop').state,'cancelled')
  assert.equal(q.read('expired').state,'expired')
  chat='other';assert.equal(q.read('high'),null);chat='local'
  assert.equal(q.read('late').state,'ready')
  const outputs=ids.map(id=>{preset=id.startsWith('b_')?'qq-b':'qq-a';const rows=q.read(id).rows;assert.deepEqual(rows,['maps',id]);return {id,rows}})
  preset='qq-a';revoked.add('low');assert.equal(q.read('low'),null)
  revoked.delete('low');assert.equal(q.read('low')?.state,'revoked','old result revived')
  assert.ok(q.enqueue(plan('no')));revoked.add('no')
  assert.ok(q.start());await wait('no','denied')
  for(let i=0;i<8;i++)assert.ok(q.enqueue(plan('burst'+i)))
  await wait('burst7','budget')
  assert.equal(conn.prepare('SELECT charges FROM g6_meter').get().charges,24)
  assert.equal(q.read('late').state,'ready')
  t=base+2*day
  assert.deepEqual((await wait('late','done')).rows,['maps','late'])
  assert.equal(conn.prepare('SELECT sum(charges) c FROM g6_meter').get().c,26)
  assert.equal(new Set(delivered()).size,delivered().length)
  hits=0;assert.ok(q.enqueue(plan('timeout')))
  await wait('timeout','failed')
  assert.ok(!delivered().includes('timeout'))
  assert.equal(conn.prepare('SELECT sum(charges) c FROM g6_meter').get().c,28)
  console.log(JSON.stringify({order,outputs,charges:28,commits:delivered().length}))
  conn.close()
 }
}finally{await plugin.stop()}
assert.equal(q.start(),false)
