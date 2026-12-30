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
 head:()=>seq,valid:(_,id)=>!revoked.has(id),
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
const pair=generateKeyPairSync('ed25519')
const input=JSON.parse(fs.readFileSync('post.json'))
const proposals=JSON.parse(fs.readFileSync('answers.json'))
let unrelated=false,g=1,active=false,conflict=false,forge=false,exact=false,first=true
Object.assign(host,{methodReviewer:pair.publicKey,enableMethod:true,proposal16:()=>first?proposals[exact?0:1]:null,
 cert16(s,n){
  const examples=(exact?['t1','t2']:['a1',unrelated?'mood':'a2']).map((event,i)=>({event,origin:'o'+i,observer:'w'+i,left:['Kit','node'][i],right:['KIT','Node'][i],same:!exact&&!(conflict&&i)}))
  const a={catalog:exact?'u':'m',g,active,examples,until:epoch+86400000}
  return {...a,signature:sign(null,Buffer.from(JSON.stringify(['M16',s,n,a])),forge?privateKey:pair.privateKey).toString('base64')}
 }})
const epoch=clock
let plugin=applyTasks(ctx,config,host),serial=0
function deliver(i){
 const [action,a,b]=input[i]
 const p=port('choose','j'+(++serial))
 assert.equal(p.action,action)
 permit={...p,confirmed:true,budget,until:clock+5000,data:action==='links'?{nodes:a,edges:b}:{topics:a,notes:b}}
 return exec(JSON.stringify([p]))
}
function half(i){
 assert.ok(add('prefer',input[i][0]))
 return [deliver(i),deliver(i+1)]
}
try{
 const roles=services.get('dshSoulBridge').roles
 for(const r of ['qq-a','qq-b'])roles.put(r,{persona:'stable'})
 const core=roles.get('qq-a')
 const cold=[...half(0),...half(2)]
 assert.ok(add('verified','coverage','a1'));assert.ok(add('verified','links','a2'))
 assert.ok(add('mood','strained','mood'))
 assert.equal(port('view').intensity,1)
 active=true;g++
 if(process.argv[2]==='negative'){
  add('prefer','coverage')
  forge=true;assert.equal(deliver(0),null);forge=false
  unrelated=true;assert.deepEqual(deliver(0),cold[0]);unrelated=false
  g++;conflict=true;assert.deepEqual(deliver(0),cold[0]);conflict=false
  assert.deepEqual(deliver(0),cold[0])
  g++;exact=true;add('verified','coverage','t1');add('verified','links','t2')
  assert.deepEqual(deliver(0),cold[0])
  g--;assert.equal(deliver(0),null)
  console.log('negative controls OK')
 }else{
 const learned=half(0)
 first=false;clock+=3700000;await plugin.stop();plugin=applyTasks(ctx,config,host)
 assert.equal(port('view').intensity,0)
 learned.push(...half(2))
 const seqA=seq;preset='qq-b';seq=0;active=false
 const control=[...half(0),...half(2)]
 preset='qq-a';seq=seqA;revoked.add('a1')
 const withdrawn=half(0)
 revoked.clear();first=true;withdrawn.push(...half(2))
 assert.deepEqual(services.get('dshSoulBridge').roles.get('qq-a'),core)
 console.log(JSON.stringify({cold,learned,control,withdrawn}))
 }
}finally{await plugin.stop()}
