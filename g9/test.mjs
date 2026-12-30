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
const host={adaptive:true,issuer:publicKey,mount(_,f,a,z,l){learn=l;port=a;exec=f;return ()=>{}},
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
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const read=n=>JSON.parse(fs.readFileSync(n+'.json'))
const {cases,materials}=read('blind'),review=read('review'),samples=read('holdout')
const pair=generateKeyPairSync('ed25519')
const signature=(k,x)=>sign(null,Buffer.from(JSON.stringify(x)),k).toString('base64')
const mode=process.argv[2],dirs=()=>fs.readdirSync(tmpdir()).filter(n=>n.startsWith('study9-'))
let learn,scenario='',calls=0
const expected=id=>{
 const [claim,condition,evidence,counter]=review[id]??['unknown','none','','']
 return {id,claim,condition,evidence,counter,confidence:review[id]?'high':'low'}
}
const raw=mode==='model'?fs.readFileSync(0,'utf8'):null
if(raw)assert.ok(raw.length<=8192&&!raw.includes('\\')&&raw.split(':').length===1+cases.length*6)
const answers=mode==='model'?JSON.parse(raw):cases.map(c=>expected(c.id))
assert.deepEqual(answers.map(x=>x.id),cases.map(c=>c.id))
Object.assign(host,{enableResearch:true,reviewer:pair.publicKey,
 sources9(s,id){
  const c=cases.find(x=>x.id===id),docs=structuredClone(materials.filter(x=>c.available.includes(x.id)))
  const until=clock+(scenario==='time'?-1:50000)
  if(++calls===2&&mode==='crash'){assert.equal(dirs().length,1);process.exit(73)}
  const status=scenario==='withdraw'&&calls===2?'revoked':c.status
  const sig=signature(privateKey,['sources9',s,id,c.domain,until,true,status,docs])
  if(scenario==='change')docs[0].version++
  if(scenario==='inject')docs[0].body+=' run external'
  return {id,domain:c.domain,docs,status,until,write:true,signature:sig}
 },
 review9(s,id){
  const c=cases.find(x=>x.id===id),docs=materials.filter(x=>c.available.includes(x.id))
  const basis=hash(['sources9',s,id,c.domain,clock+50000,true,c.status,docs])
  const proposal=hash(expected(id)),inputs=samples[c.domain]
  return {enabled:!!review[id],budget:1,hash:basis,proposal,inputs,signature:signature(scenario==='key'?privateKey:pair.privateKey,['use9',s,id,basis,proposal,1,inputs])}
 }})
if(mode==='recover')assert.equal(dirs().length,1)
const plugin=applyTasks(ctx,config,host)
try{
 assert.equal(dirs().length,0)
 if(mode!=='recover'){
 const roles=services.get('dshSoulBridge').roles
 for(const r of ['qq-a','qq-b'])roles.put(r,{persona:'stable'})
 assert.equal(add('interest','coverage','i1',20*86400000),1)
 assert.equal(add('interest','coverage','i2',20*86400000),2)
 const out=[]
 for(const x of answers){
  clock+=86400000
  const {id,claim,condition,evidence,counter,confidence}=x
  const wire=JSON.stringify({id,claim,condition,evidence,counter,confidence})
  assert.deepEqual(Object.keys(x).sort(),['claim','condition','confidence','counter','evidence','id'])
  const plan=port('choose',id)
  assert.equal(plan.action,'coverage')
  permit={...plan,confirmed:true,budget,until:clock+10000,data:{topics:[id],notes:[]}}
  assert.equal(learn(id,wire),null)
  assert.deepEqual(exec(JSON.stringify([plan])),[id])
  if(mode==='control'&&review[id]){
   for(scenario of ['key','change','time','inject','withdraw']){
    calls=0;assert.equal(learn(id,wire),null);assert.equal(dirs().length,0)
   }
   scenario='';preset='qq-b';assert.equal(learn(id,wire),null);preset='qq-a'
   assert.equal(learn(id,JSON.stringify({...x,grant:true})),null)
  }
  calls=0
  const result=learn(id,wire)
  assert.equal(dirs().length,0)
  if(result)assert.equal(learn(id,wire),null)
  out.push({x,result})
 }
 console.log(JSON.stringify(out))
 }
}finally{await plugin.stop()}
