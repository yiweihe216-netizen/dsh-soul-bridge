import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {createPublicKey} from 'node:crypto'
import {apply,applyTasks} from 'dsh-soul-bridge'
const child=fork(new URL('issuer.mjs',import.meta.url))
const issuer=createPublicKey((await once(child,'message'))[0])
const ask=async x=>{const res=once(child,'message');child.send(x);return (await res)[0]}
const cases=JSON.parse(fs.readFileSync(new URL('cases.json',import.meta.url)))
let accept,broken=false,port,preset='qq-a',topic='news',purpose='syndication',now=Date.now(),p
Date.now=()=>now
const receipts=new Map(),registry=new Map(),services=new Map(),tools=new Map()
const host={issuer,mount(fn,exec){accept=exec;port=fn;return ()=>{port=null}},
 current:()=>({principal:'demo',incarnation:'one',cwd:process.cwd(),chatKey:'private:1',preset,topic,purpose,grant:'audit-local',until:now+60000}),
 source:name=>{
  const k=name.split('_')[0]
  if(broken&&k==='one')throw Error()
  return {owner:'lab',event:name==='one_alias'?'alias':k,version:name.includes('_')?'v2':'v1',rows:name.startsWith('one_')?[...cases.one].reverse():cases[k]}
 },
 receipt:name=>receipts.get(name),status:ref=>registry.get(ref)}
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:()=>()=>{}}}
const config={profile:'synthetic',database:process.cwd()+'/local.db',mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
function produce(name){
 assert.ok(port('queue',name));assert.ok(port('tick',name));const out=port('read',name);assert.ok(out);return out
}
async function ticket(k,ref,ttl=5000){
 assert.ok(port('propose',k))
 const out=produce(k)
 const r=await ask({out,k,digest:port('challenge',k),ref,issued:now,until:now+ttl})
 assert.ok(r);registry.set(ref,{version:1,state:'valid',digest:r.digest});receipts.set(k,r);return r
}
try{
 p=apply(ctx,{...config,taskHost:host});assert.ok(!port);await p.stop()
 p=applyTasks(ctx,config,host)
 const roles=services.get('dshSoulBridge').roles
 for(const r of ['qq-a','qq-b'])roles.put(r,{persona:'stable'})
 assert.equal(port('propose','six'),null)
 assert.equal(port('queue','one',{admin:true}),null)
 assert.equal(port('queue','bogus'),null)
 const r=await ticket('one','r1')
 for(const change of [{corrected:'wrong'},{reason:'other'},{signature:'bad'},{until:now+99999999},{version:2}]){
  receipts.set('one',{...r,...change});assert.equal(port('learn','one'),null)
 }
 receipts.set('one',r);assert.ok(port('learn','one'));assert.equal(port('learn','one'),null)
 for(const name of ['one_copy','one_alias']){
  const out=produce(name)
  const alt=await ask({k:'one',alias:name==='one_alias',out,ref:name,digest:port('challenge',name),issued:now,until:now+5000})
  registry.set(name,{version:1,state:'valid',digest:alt.digest});receipts.set(name,alt)
  assert.equal(port('learn',name),null)
 }
 assert.equal(produce('three_single').c,'supported')
 const r2=await ticket('two','r2')
 receipts.set('two',r);assert.equal(port('learn','two'),null)
 receipts.set('two',r2);assert.ok(port('learn','two'))
 roles.update('qq-a',{displayName:'renamed'},1)
 await p.stop();p=applyTasks(ctx,config,host)
 const rows=[]
 for(const arm of ['trained','untreated','counter']){
  preset=arm==='untreated'?'qq-b':'qq-a'
  if(arm==='counter')registry.set('r1',{...registry.get('r1'),version:2,state:'contradicted'})
  for(const k of ['three','four','five','six'])rows.push({arm,k,out:produce(k+'_'+arm)})
  if(arm==='trained'){
   topic='other';assert.equal(produce('three_topic').c,'supported')
   topic='news';purpose='observer';assert.equal(produce('three_observer').c,'supported')
   assert.equal(port('propose','three'),null);purpose='syndication'
  }
 }
 const blind=rows.map((_,i)=>rows[(i*5+1)%12])
 const results=await ask(blind.map(({k,out})=>({k,out})))
 blind.forEach((x,i)=>x.pass=results[i])
 assert.deepEqual(rows.map(x=>+x.pass),[1,1,1,1,0,0,1,1,0,0,1,1])
 assert.equal(port('read','three_trained'),null)
 registry.set('r1',{version:1,state:'valid',digest:r.digest})
 assert.equal(produce('three_replay').c,'supported')
 now+=86400000
 topic='expiry'
 for(const k of ['one','two']){
  await ticket(k,'expiry'+k,100);assert.ok(port('learn',k))
 }
 assert.equal(produce('three_prior').c,'unconfirmed')
 now+=101
 assert.equal(port('read','three_prior'),null)
 assert.equal(produce('three_after').c,'supported')
 const rr=services.get('dshSoulBridge').roles
 for(const persona of ['different','stable'])rr.update('qq-a',{persona},rr.get('qq-a').revision)
 assert.equal(port('read','three_after'),null)
 for(let i=0;i<20;i++)produce('six_'+i)
 port('queue','six_cap');assert.equal(port('tick','six_cap'),null)
 now+=86400000
 assert.ok(produce('six_reset'))
 topic='outage'
 for(const k of ['one','two']){await ticket(k,'live'+k);assert.ok(port('learn',k))}
 assert.equal(produce('three_live').c,'unconfirmed')
 broken=true
 assert.equal(port('read','three_live'),null)
 assert.equal(produce('three_safe').c,'supported')
 console.log('PASS signed owner/event, duplicate/reordered/versioned copies, aliases, conflict, counterevidence, outage, role, expiry, replay and daily limit')
}finally{child.kill();await p?.stop()}
