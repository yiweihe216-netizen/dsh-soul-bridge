let forge=false
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {applyTasks,parsePlans} from 'dsh-soul-bridge'
const services=new Map(),tools=new Map()
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:()=>()=>{}}}
const config={profile:'synthetic',database:process.cwd()+'/replay.db',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
import {sign} from 'node:crypto'
import {createPrivateKey,createPublicKey} from 'node:crypto'
if(!fs.existsSync('key'))fs.writeFileSync('key',generateKeyPairSync('ed25519').privateKey.export({format:'der',type:'pkcs8'}),{mode:384})
const privateKey=createPrivateKey({key:fs.readFileSync('key'),format:'der',type:'pkcs8'}),publicKey=createPublicKey(privateKey)
const load=k=>JSON.parse(fs.readFileSync(k+'.json'))
const inputs=['desk','maintenance','neutral'].flatMap(load)
let queue;let preset='qq-a',jobs=[],domain='desk',enabled=true,port,events=load('events'),validation=load('graded')
const until=Date.now()+600000
const host={issuer:publicKey,enableDispatch:true,current:()=>({principal:'owner',cwd:process.cwd(),chatKey:'local',preset,incarnation:'one',grant:'audit-local',purpose:'observer',topic:'capacity',until}),source:()=>null,receipt:()=>null,status:()=>null,
 mount(...args){port=args[6];queue=args[5];return ()=>{}},
 dispatch14(s,op,c){
 const body={state,g,until,events,validation,refs,jobs,domain}
 const signature=sign(null,Buffer.from(JSON.stringify(['G14',s,op,c,body])),privateKey).toString('base64')
 return {...body,signature:forge?'bad':replay??signature}
 }}
const make=prefix=>Array.from({length:5},(_,i)=>({event:prefix+i,origin:'o'+i,observer:'w'+i,at:1,end:2000000000000}))
let state='active',g=1,refs=make('a'),replay=null
import {plan} from './planner.mjs'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as wait} from 'node:timers/promises'
const data=load('data'),observed=load('observed'),runs={}
const fit=[0,1,2].map(k=>data.train.filter((j,n)=>plan(j,k).reduce((v,[i])=>v+j[i][0]*j[i][1],0)===observed[n]).length)
const learned=fit.indexOf(Math.max(...fit))
console.log({fit,learned})
const due=Date.now(),allow=new Map()
Object.assign(host,{enableQueue:true,background10:true,plan10(id,s){
 const resource='inventory',priority=1,budget=2,data=allow.get(id)
 const signature=sign(null,Buffer.from(JSON.stringify(['local10',s,id,'coverage',resource,due,until,priority,budget,data])),privateKey).toString('base64')
 return {enabled:!!data,context:host.current(),resource,priority,budget,data,due,until,signature}
}})
fs.mkdirSync('out')
for(const group of ['validation','post','reject'])for(const [n,j] of data[group].entries())for(let arm=0;arm<4;arm++){
 const name=group+n+'a'+arm,database=process.cwd()+'/'+name+'.db'
 const plugin=applyTasks(ctx,{...config,database},host)
 try{
  services.get('dshSoulBridge').roles.put(preset,{persona:'stable'})
  const started=performance.now()
  queue.start()
  async function work(id,topics,notes){
   allow.set(id,{topics,notes})
   assert.ok(queue.enqueue(JSON.stringify([{id,action:'coverage',resource:'inventory'}])))
   for(let k=0;k<160;k++){
    await wait(10)
    const result=queue.read(id)
    if(result?.state==='done')return result.rows
   }
   throw Error('timeout')
  }
  const discovered=await work(name,j.map((_,i)=>name+'j'+i),[])
  assert.equal(discovered.length,j.length)
  jobs=j.map(row=>row.slice(0,4))
  if(arm===1)assert.ok(port('train').pass)
  const t=performance.now()
  const order=arm===1?port('plan'):arm===0?j.map((_,i)=>i):null
  if(arm===1)assert.ok(order)
  const p=plan(j,arm===3?learned:0,order)
  const planningMs=performance.now()-t
  for(const [i] of [...p].sort((a,b)=>a[2]-b[2])){
   const id=discovered[i],seen=id+'-known'
   const rows=await work(id,[seen,id+'-missing'],[seen])
   fs.writeFileSync('out/'+id+'.json',JSON.stringify(rows),{flag:'wx',mode:0o600})
  }
  const conn=new DatabaseSync(database,{readOnly:true})
  const cost=conn.prepare('select sum(charges) n from g6_meter').get().n;conn.close()
  runs[name]={plan:p,discovered,cost,planningMs,ms:performance.now()-started}
 }finally{await plugin.stop();allow.clear()}
}
fs.writeFileSync('runs.json',JSON.stringify(runs))
