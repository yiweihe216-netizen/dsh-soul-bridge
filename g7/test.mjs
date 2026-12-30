import fs from 'node:fs'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {applyTasks,parsePlans} from 'dsh-soul-bridge'
const services=new Map(),tools=new Map()
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:()=>()=>{}}}
const config={profile:'synthetic',database:process.cwd()+'/replay.db',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
import {sign} from 'node:crypto'
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
let port,exec,preset='qq-a',clock=Date.now(),seq=0,event,permit,budget=2,corrupt=false
Date.now=()=>clock
const revoked=new Set(),data={coverage:{topics:['geometry','maps'],notes:['maps']},links:{nodes:['ship'],edges:[['ship','review']]},reconcile:{counts:[['box',12,5,6]]}}
const host={adaptive:true,issuer:publicKey,mount(_,f,a){port=a;exec=f;return ()=>{}},
 current:()=>({principal:'demo',incarnation:'one',cwd:process.cwd(),chatKey:'private:1',preset,topic:'study',purpose:'observer',grant:'audit-local',until:clock+5000}),
 source:()=>null,receipt:()=>null,status:()=>null,approved:()=>permit,
 goal:()=>({budget,resources:{coverage:'c',reconcile:'r',links:'l'}}),
 head:()=>preset==='qq-a'?seq:0,valid:(_,id)=>!revoked.has(id),
 event(s,n){
  const {id,kind,value,ttl}=event,until=clock+ttl
  return {seq:n,id,kind,value,at:clock,until,signature:sign(null,Buffer.from(JSON.stringify(['G7',corrupt?'fake':s,n,id,kind,value,clock,until])),privateKey).toString('base64')}
 }}
function add(kind,value,id='ev'+(seq+1),ttl=86400000){
 event={kind,value,id,ttl}
 const n=port('sync')
 if(n)seq=n
 return n
}
const pick=id=>port('choose',id)
const outputs=[]
function deliver(id){
 const p=pick(id)
 permit={...p,confirmed:true,budget,until:clock+5000,data:data[p.action]}
 const result=exec(JSON.stringify([p]))
 outputs.push([id,p.action,result])
}
let plugin=applyTasks(ctx,config,host)
try{
 const roles=services.get('dshSoulBridge').roles
 for(const r of ['qq-a','qq-b'])roles.put(r,{persona:'stable'})
 const core=roles.get('qq-a')
 assert.equal(pick('first').action,'confirm')
 corrupt=true;assert.equal(add('prefer','links'),null);corrupt=false
 assert.equal(add('permission','all'),null)
 assert.ok(add('prefer','reconcile'))
 assert.equal(add('prefer','links','ev1'),null)
 deliver('first')
 const stale=pick('stale')
 permit={...stale,confirmed:true,budget,until:clock+5000,data:data.reconcile}
 assert.ok(add('prefer','coverage'))
 assert.equal(exec(JSON.stringify([stale])),null)
 await plugin.stop();plugin=applyTasks(ctx,config,host)
 deliver('corrected')
 budget=1;assert.equal(pick('low').action,'abstain');budget=2
 preset='qq-b';deliver('untreated');preset='qq-a'
 revoked.add('ev2');deliver('withdrawn')
 add('release','none')
 add('interest','links');assert.equal(pick('one').action,'confirm')
 add('interest','links');add('verified','links');add('mood','strained')
 assert.equal(port('view').method,'ev6')
 deliver('interest')
 clock+=1800000;assert.equal(port('view').intensity,0.5)
 add('against','links');deliver('counter')
 add('prefer','coverage');deliver('override')
 add('rollback',8);deliver('rollback')
 add('prefer','links',undefined,100);clock+=101
 assert.equal(pick('expired').action,'confirm')
 clock+=1800000;assert.equal(port('view').mood,null)
 for(let i=0;i<36;i++)assert.ok(add('mood','calm'))
 assert.ok(port('view').refs.length<=32)
 assert.equal(add('interest','links','ev1'),null)
 assert.deepEqual(services.get('dshSoulBridge').roles.get('qq-a'),core)
 console.log(JSON.stringify(outputs))
}finally{await plugin.stop()}
