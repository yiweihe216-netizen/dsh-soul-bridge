import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
const base=path.resolve(process.argv[2]||'.'),version=JSON.parse(fs.readFileSync(path.join(base,'package/package.json'))).version
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'tar-isolated-'))
try{
 process.chdir(tmp)
 process.env.DSH_HOME=tmp
 process.env.HOME=tmp
 const installed=path.join(tmp,'node_modules/dsh-soul-bridge')
 fs.mkdirSync(installed,{recursive:true})
 execFileSync('tar',['-xf',path.join(base,'dsh-soul-bridge-'+version+'.tgz'),'--strip-components=1','-C',installed])
 assert.equal(JSON.parse(fs.readFileSync(path.join(installed,'package.json'))).version,version)
 console.log('PASS local tar only',version)
 const {apply}=await import(pathToFileURL(path.join(installed,'index.js')))
 for(let boot=0;boot<2;boot++){
  const services=new Map(),commands=new Map()
  const ctx={get:k=>services.get(k),provide:(k,v)=>{services.set(k,v);return ()=>services.delete(k)},set:(k,v)=>services.set(k,v),
   on:()=>()=>{},systemPrompt:{section:()=>()=>{}},tools:{register:()=>()=>{}},commands:{register:c=>{commands.set(c.name,c);return ()=>commands.delete(c.name)}}}
  const plugin=apply(ctx,{profile:'synthetic-qq',database:path.join(tmp,'test.sqlite'),mode:'lite',injectHarness:false,evolution:{enabled:false},memory:{enabled:true,mirror:false,maintenance:false,collaboration:false,presetScopes:{'qq-girlfriend':'preset:qq-girlfriend'}}})
  try{
   const bridge=ctx.get('dshSoulBridge')
   assert.ok(bridge?.roles)
   assert.equal('store' in bridge,false)
   if(!boot)bridge.roles.put('qq-girlfriend',{persona:'synthetic-only'})
   assert.equal(bridge.roles.get('qq-girlfriend').persona,'synthetic-only')
   const scopes=[]
   for(const agentPreset of [undefined,'qq-girlfriend','other']){
    const session={id:agentPreset||'main',header:{cwd:tmp,agentPreset},messages:[]}
    scopes.push((await bridge.flush(session)).scope)
    const result=await commands.get('soul').handler({agent:{session},rawInput:'status'})
    assert.equal(result.kind,'success',result.text?.slice(0,120))
   }
   assert.equal(new Set(scopes).size,3)
   assert.equal(scopes[1],'preset:qq-girlfriend')
   console.log('PASS synthetic host boot',boot+1,'roles, 3 scopes, /soul status x3')
  }finally{await plugin.stop()}
 }
 console.log('PASS both stops')
}finally{process.chdir(base);fs.rmSync(tmp,{recursive:true,force:true})}
