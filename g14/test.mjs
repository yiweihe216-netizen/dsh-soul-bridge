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
let preset='qq-a',jobs=[],domain='desk',enabled=true,port,events=load('events'),validation=load('graded')
const until=Date.now()+600000
const host={issuer:publicKey,enableDispatch:true,current:()=>({principal:'owner',cwd:process.cwd(),chatKey:'local',preset,incarnation:'one',grant:'audit-local',purpose:'observer',topic:'capacity',until}),source:()=>null,receipt:()=>null,status:()=>null,
 mount(...args){port=args[6];return ()=>{}},
 dispatch14(s,op,c){
 const body={state,g,until,events,validation,refs,jobs,domain}
 const signature=sign(null,Buffer.from(JSON.stringify(['G14',s,op,c,body])),privateKey).toString('base64')
 return {...body,signature:forge?'bad':replay??signature}
 }}
const make=prefix=>Array.from({length:5},(_,i)=>({event:prefix+i,origin:'o'+i,observer:'w'+i,at:1,end:2000000000000}))
let state='active',g=1,refs=make('a'),replay=null
const plugin=applyTasks(ctx,config,host)
const roles=services.get('dshSoulBridge').roles
const init=()=>{for(const p of ['qq-a','qq-b'])roles.put(p,{persona:'stable'})}
const ok=()=>assert.ok(port('train')?.pass)
const deny=(op='train')=>assert.equal(port(op),null)
jobs=inputs[1]
try{
 switch(process.argv[2]){
 case 'train':
 init();ok();deny();console.log('trained once');break
 case 'withdraw':
 assert.notDeepEqual(port('plan'),[0,1,2,3])
 state='revoked';assert.equal(port('revoke'),true);break
 case 'restart':
 deny();deny('plan');g=2;deny();refs=make('b');deny()
 for(const [j,y] of [...events,...validation]){j.reverse();for(let i=0;i<y.length;i++)y[i]=3-y[i]}
 deny()
 events=load('events');validation=load('graded')
 for(const [j] of [...events,...validation])for(const r of j){r[2]*=2;r[3]*=2}
 ok();g=1;deny('plan');g=2;state='conflict';deny('plan');state='active';deny('plan')
 console.log('restart, renewal, changed IDs, row permutation, fresh evidence, rollback and conflict passed');break
 case 'generation':init();ok();g=2;deny();g=1;deny('plan');console.log('higher valid generation supersedes old even on training refusal');break
 case 'security':
 init();forge=true;deny();forge=false
 replay=host.dispatch14('wrong','train','old').signature;deny();replay=null
 refs[0].origin='o1';deny();refs=make('a');refs[0].observer='w1';deny()
 refs=make('a');refs[0].end=2;deny();refs=make('a');ok()
 preset='qq-b';assert.deepEqual(port('plan'),[0,1,2,3]);preset='qq-a'
 for(const persona of ['changed','stable'])roles.update(preset,{persona},roles.get(preset).revision)
 deny('plan');g++;deny()
 console.log('forgery, replay, related sources, expired evidence, role and core rollback passed');break
 case 'score':{
 init();ok()
 const batch=()=>inputs.map((j,i)=>{domain=i>=4&&i<8?'maintenance':'desk';jobs=j;return port('plan')})
 const learned=batch();preset='qq-b';const control=batch()
 assert.ok(port('plan'));deny('plan')
 console.log(JSON.stringify({train:'accepted',learned,control}));break}
 }
}finally{await plugin.stop()}
