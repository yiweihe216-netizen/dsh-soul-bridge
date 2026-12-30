import {diffTrees} from './node_modules/dsh-soul-bridge/src/tree.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {apply} from 'dsh-soul-bridge'
const services=new Map(),tools=new Map()
const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:c=>{tools.set(c.name,c);return ()=>tools.delete(c.name)}},commands:{register:c=>{tools.set(c.name,c);return ()=>{}}}}
const config={provider:'offline',model:'fixture',profile:'synthetic',database:process.cwd()+'/replay.db',mode:'evolve',injectHarness:false,evolution:{enabled:true,provider:'offline',model:'fixture'},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false}}
import {Store} from './node_modules/dsh-soul-bridge/src/store.js'
import {gitContext} from './node_modules/dsh-soul-bridge/src/util.js'
const session={id:'test',header:{cwd:process.cwd()}}
const scope=gitContext(session).scope
services.set('llm',{stream(){throw Error('offline')}})
const plugin=apply(ctx,config)
const store=new Store(config.database)
try{
 const put=(kind,n)=>store.putRev(scope,{'notes.md':Array.from({length:n},(_,i)=>kind+i).join('\n')})
 const call=async(name,a,b)=>tools.get(name).handler({agent:{session,cwd:process.cwd()},rawInput:(name==='soul'?'evolve ':'')+'diff '+a+' '+b})
 const checks={}
 for(const [m,n] of [[401,4],[211,277],[402,0],[0,403],[200,200],[1,1],[1,0],[0,1],[0,0],[201,200]]){
  const old=Array.from({length:m},(_,i)=>'甲'+i),next=Array.from({length:n},(_,i)=>'乙'+i)
  const files=x=>({'notes.md':['头',...x,'尾'].join('\n')})
  const a=store.putRev(scope,files(old)),b=store.putRev(scope,files(next))
  const raw=await call('evolve',a,b),view=await call('soul',a,b)
  assert.equal(raw.kind,'success');assert.equal(view.kind,'success')
  const h=JSON.parse(raw.text).hunks
  if(!m&&!n){checks.same=h.length===0;continue}
  const lines=h[0].lines
  assert.equal(h[0].at,2)
  const minus=lines.filter(x=>x.startsWith('-')),plus=lines.filter(x=>x.startsWith('+'))
  const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y)
  const valid=lines.length<=400&&eq(minus,old.slice(0,minus.length).map(s=>'-'+s))&&eq(plus,next.slice(0,plus.length).map(s=>'+'+s))
  const tag=m+'_'+n
  if(m+n<=400)checks['stable'+tag]=valid&&eq(lines,[...old.map(s=>'-'+s),...next.map(s=>'+'+s)])
  else{
   const label='[partial] removed='+m+' added='+n+' omittedOld='+(m-minus.length)+' omittedNew='+(n-plus.length)
   checks['raw'+tag]=valid&&lines.length===400&&lines[0]===label&&(!m||minus.length>0)&&(!n||plus.length>0)
   checks['view'+tag]=view.text.includes('\n'+label+'\n')
  }
 }
 for(const cap of [0,1,2,3,5]){
  const lines=diffTrees({a:'a\nb\nc'},{a:'x\ny\nz'},{maxLines:cap}).hunks[0].lines
  checks['bound'+cap]=lines.length<=cap
 }
 console.log(JSON.stringify(checks))
}finally{store.close();await plugin.stop()}
