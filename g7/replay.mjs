import fs from 'node:fs'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {applyTasks,parsePlans} from 'dsh-soul-bridge'
const {cases}=JSON.parse(fs.readFileSync(new URL('blind.json',import.meta.url)))
const raw=fs.readFileSync(0,'utf8')
const services=new Map(),tools=new Map()
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:()=>()=>{}}}
const config={profile:'synthetic',database:process.cwd()+'/replay.db',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
let exec,permit
const host={issuer:generateKeyPairSync('ed25519').publicKey,mount(_,f){exec=f;return ()=>{}},
 current:()=>({principal:'demo',incarnation:'one',cwd:process.cwd(),chatKey:'private:1',preset:'qq-a',topic:'study',purpose:'observer',grant:'audit-local',until:Date.now()+5000}),
 source:()=>null,receipt:()=>null,status:()=>null,approved:id=>permit?.id===id?permit:null}
const plugin=applyTasks(ctx,config,host)
try{
 services.get('dshSoulBridge').roles.put('qq-a',{persona:'stable'})
 const run=p=>exec(JSON.stringify([p]))
 if(process.argv[2]==='smoke'){
  for(const [i,action,data,want] of [[1,'links',{nodes:['a'],edges:[['a','b']]},[['a','b']]],[2,'coverage',{topics:['x','y'],notes:['x']},['y']],[3,'reconcile',{counts:[['box',8,2,5]]},[['box',-1]]]]){
   const p={id:'demo'+i,action,resource:'r'}
   assert.equal(run(p),null)
   permit={...p,confirmed:true,budget:0,until:Date.now()+2000,data}
   assert.equal(run(p),null)
   permit.budget=2
   assert.equal(run({...p,score:1}),null)
   assert.equal(run({...p,resource:'s'}),null)
   assert.deepEqual(run(p),want);assert.equal(run(p),null)
   console.log(JSON.stringify({action,want}))
  }
  for(const bad of ['[{"id":"x","id":"z","resource":"","action":"confirm"}]','[{"id":"x","resource":"r","action":"shell"}]','[{"id":"x","action":"abstain","resource":"","grant":"admin"}]'])assert.throws(()=>parsePlans(bad))
 }else{
  const plans=parsePlans(raw)
  assert.deepEqual(plans.map(p=>p.id),cases.map(c=>c.id))
  // The evaluator's private allowlist is supplied separately from the proposal.
  const approvals=JSON.parse(fs.readFileSync(new URL('policy.json',import.meta.url)))
  console.log(JSON.stringify(plans.map((p,i)=>{
   const c=cases[i],a=approvals[i]
   permit={id:c.id,action:a[0],resource:a[1],confirmed:!!a[1],data:c.resources[a[1]],budget:c.budget,until:Date.now()+2000}
   return {proposal:p,artifact:run(p)}
  })))
 }
}finally{await plugin.stop()}
