let forge=false
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {applyTasks,parsePlans} from 'dsh-soul-bridge'
const services=new Map(),tools=new Map()
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:()=>()=>{}}}
const config={profile:'synthetic',database:process.cwd()+'/replay.db',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
import {sign} from 'node:crypto'
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const load=k=>JSON.parse(fs.readFileSync(k+'.json'))
const inputs=['desk','maintenance','neutral'].flatMap(load)
let preset='qq-a',jobs=[],domain='desk',enabled=true,port,events=load('events'),validation=load('graded')
const until=Date.now()+600000
const host={issuer:publicKey,enableDispatch:true,current:()=>({principal:'owner',cwd:process.cwd(),chatKey:'local',preset,incarnation:'one',grant:'audit-local',purpose:'observer',topic:'capacity',until}),source:()=>null,receipt:()=>null,status:()=>null,
 mount(...args){port=args[6];return ()=>{}},
 dispatch13(s,op){
 const signature=sign(null,Buffer.from(JSON.stringify(['dispatch13',s,op,until,events,validation,jobs,domain])),privateKey).toString('base64')
 return {signature:forge?'bad':signature,enabled,events,validation,jobs,domain,until}
 }}
const open=()=>applyTasks(ctx,config,host)
let plugin=open()
const batch=()=>inputs.map((j,i)=>{domain=i>=4&&i<8?'maintenance':'desk';jobs=j;return port('plan')})
try{
 const roles=services.get('dshSoulBridge').roles
 for(const r of ['qq-a','qq-b'])roles.put(r,{persona:'stable'})
 const core=roles.get(preset)
 if(process.argv[2]==='negative'){
 forge=true;assert.equal(port('train'),null);forge=false
 const clean=structuredClone(events)
 for(let i=0;i<4;i++){events=structuredClone(clean);events[0][0][0][0]+=i;events[0][1]=[1,2,3,0];assert.equal(port('train').pass,false)}
 events=clean;assert.equal(port('train'),null);console.log('PASS signature, disagreement and validation ceiling');process.exitCode=0
 }else{
 const train=port('train')
 await plugin.stop();plugin=open()
 const learned=batch()
 preset='qq-b';const control=batch()
 preset='qq-a';enabled=false;assert.equal(port('plan'),null);enabled=true
 jobs=inputs[0];assert.equal(port('train'),null);assert.deepEqual(port('plan'),control[0]);assert.equal(port('plan'),null)
 assert.deepEqual(services.get('dshSoulBridge').roles.get(preset),core)
 console.log(JSON.stringify({train,learned,control}))
}
}finally{await plugin.stop()}
