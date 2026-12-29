import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {roleStorage,presetOf,presetMemoryScope} from '../src/roles.js'
import {persona} from '../src/persona.js'
const s=agentPreset=>({header:{agentPreset,cwd:'/same'}})
test('Chinese names, legacy underscores and truncated prefixes remain distinct',()=>{
 const p=persona(new DatabaseSync(':memory:'))
 const names=['角色甲','角色乙','___','x'.repeat(64),'x'.repeat(64)+'a','x'.repeat(64)+'b','a/b','a_b']
 for(const name of names)p.write(s(name),'goal',name)
 for(const name of names)assert.deepEqual(p.status(s(name)).goals.map(g=>g.body),[name])
 assert.equal(presetOf(s('qq-girlfriend')),'qq-girlfriend')
})
test('unmapped graph isolation, alias defense and main compatibility',()=>{
 const base={scope:'main',legacyScopes:['old'],repoRoot:'/same'}
 for(const mapping of [undefined,{'角色甲':'main','角色乙':'main'}]){
  const graphs=['角色甲','角色乙','constructor','other'].map(name=>presetMemoryScope(s(name),base,mapping))
  assert.equal(new Set(graphs.map(g=>g.scope)).size,4)
  for(const g of graphs){assert.notEqual(g.scope,'main');assert.deepEqual(g.legacyScopes,[])}
  assert.equal(presetMemoryScope(s('standard'),base,mapping),base)
 }
})
test('two SQLite writers: reject stale data, reconcile explicitly, reopen',t=>{
 const dir=mkdtempSync(join(tmpdir(),'bridge-check-')),file=join(dir,'db')
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const x=new DatabaseSync(file),y=new DatabaseSync(file)
 const a=roleStorage(x),b=roleStorage(y)
 const first=a.put('qq',{soulState:{x:0,y:0}})
 const stale=b.get('qq')
 a.update('qq',{soulState:{x:1,y:0}},first.revision)
 assert.throws(()=>b.update('qq',{soulState:{...stale.soulState,y:1}},stale.revision),{code:'ROLE_CONFLICT'})
 assert.throws(()=>b.update('qq',{}),{code:'ROLE_CONFLICT'})
 assert.throws(()=>b.put('qq',{}),{code:'ROLE_CONFLICT'})
 assert.equal(b.history('qq').length,2)
 const fresh=b.get('qq')
 b.update('qq',{soulState:{...fresh.soulState,y:1}},fresh.revision)
 x.close();y.close()
 const z=new DatabaseSync(file)
 assert.deepEqual(roleStorage(z).get('qq').soulState,{x:1,y:1});z.close()
})
