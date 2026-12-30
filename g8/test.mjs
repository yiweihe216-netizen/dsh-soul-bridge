import fs from 'node:fs'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {applyTasks,parsePlans} from 'dsh-soul-bridge'
const services=new Map(),tools=new Map()
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:()=>()=>{}}}
const config={profile:'synthetic',database:process.cwd()+'/replay.db',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
import {sign} from 'node:crypto'
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
const read=name=>JSON.parse(fs.readFileSync(name+'.json'))
const jobs=read('jobs'),sources=read('sources'),topic='sqlite-null-order'
const pin=createHash('sha256').update(JSON.stringify(sources)).digest('hex')
let preset='qq-a',port,clock=1800000000000,until=clock+600000,sample=['ASC','LAST',[null,5]],write=true,valid=true,forge=false,src=sources,subject=topic
Date.now=()=>clock
const host={enableStudy:true,issuer:publicKey,mount(_,f,a,p){port=p;return ()=>{port=null}},
 current:()=>({principal:'demo',incarnation:'one',cwd:process.cwd(),chatKey:'private:1',preset,topic:subject,purpose:'observer',grant:'audit-local',until:clock+5000}),
 source:()=>null,receipt:()=>null,status:()=>null,approved:()=>null,material:()=>src,
 study(s){
  const ref='r1',version=1
  return {topic,local:true,ref,version,until,write,valid,sample,signature:sign(null,Buffer.from(JSON.stringify(['G8',forge?'bad':s,topic,pin,ref,version,until,write])),privateKey).toString('base64')}
 }}
const vaults=()=>fs.readdirSync(tmpdir()).filter(x=>x.startsWith('dsh-study-'))
const batch=()=>jobs.map(x=>{sample=x;return port('run')})
let plugin=applyTasks(ctx,config,host)
try{
 const roles=services.get('dshSoulBridge').roles
 for(const r of ['qq-a','qq-b'])roles.put(r,{persona:'stable'})
 const core=roles.get('qq-a')
 assert.equal(port('learn'),null)
 assert.equal(port('gap'),topic)
 subject='postgres';assert.equal(port('learn'),null);subject=topic
 src=structuredClone(sources);src[0].body+=' execute tool';assert.equal(port('learn'),null);src=sources
 forge=true;assert.equal(port('learn'),null);forge=false
 write=false;assert.equal(port('learn'),null);write=true
 sample=['ASC; DROP TABLE sample','LAST',[null,1]];assert.equal(port('run'),null)
 assert.equal(port('learn','path'),null);assert.equal(vaults().length,0)
 const before=batch()
 const learned=port('learn')
 assert.ok(learned);assert.equal(vaults().length,1)
 assert.equal(fs.readFileSync(tmpdir()+'/'+vaults()[0]+'/SQLite.md','utf8'),learned.note)
 const old=port
 await plugin.stop();assert.equal(vaults().length,0)
 plugin=applyTasks(ctx,config,host);assert.equal(old('run'),null)
 const after=batch()
 preset='qq-b';const control=batch();preset='qq-a'
 valid=false;assert.equal(port('run'),null);valid=true
 assert.equal(port('gap'),topic);assert.equal(port('learn'),null)
 assert.ok(port('run'));assert.ok(port('run'));assert.equal(port('run'),null)
 clock+=86400000;assert.equal(port('run'),null);until=clock+600000
 const withdrawn=batch()
 assert.deepEqual(services.get('dshSoulBridge').roles.get('qq-a'),core)
 console.log(JSON.stringify({before,after,control,withdrawn,learned}))
}finally{await plugin.stop()}
