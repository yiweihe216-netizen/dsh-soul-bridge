import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {growthEngine} from './growth.mjs'
import {mindCommand,goalTick,requestAdvice,researchControl,localAdvisor} from './goals.mjs'
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'advisor-')),s={},owner='123456',now=Date.UTC(2026,2,1)
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.mkdirSync(path.join(root,'材料'))
 const write=(name,tag='反例')=>fs.writeFileSync(path.join(root,'材料',name+'.md'),'# 经济观察？\n支持 | secret | 私人材料一\n'+tag+' | other | 私人材料二')
 write('aa');write('bb');write('cc','支持')
 growthEngine(s,owner,now).ownerInput('开启人格成长')
 for(const d of [2,1])growthEngine(s,owner,now-d*86400000).signal('经济',1)
 const cmd=line=>mindCommand(root,s,owner,line,now)
 cmd('开启自主研究')
 return {s,write,cmd,ask:fn=>requestAdvice(root,s,owner,fn,now),tick:a=>goalTick(root,s,owner,now,a),control:x=>researchControl(root,s,owner,x,now)}
}
test('numeric choices only, model chooses within eligible conflicts and cannot recharge',async t=>{
 const {s,ask,tick}=fixture(t)
 const a=await ask(rows=>{
  assert.equal(rows.length,2)
  assert.doesNotMatch(JSON.stringify(rows),/私人|经济|secret|123456|aa|bb/)
  return {slot:1,reason:'balance'}
 })
 assert.equal(tick(a).advised,true)
 assert.equal(s.goalsV1.mind.events[0].code,'bb')
 assert.equal(tick(a).advised,false)
 let n=0
 await ask(()=>n++)
 assert.equal(n,0)
 assert.match(tick().result,/预算/)
})
test('intervening pause, changed version and owner priority override pending response',async t=>{
 const {s,cmd,write,control,ask,tick}=fixture(t)
 const a=await ask(()=>({slot:1,reason:'continuity'}))
 cmd('暂停自主研究')
 assert.match(tick(a).result,/暂停/)
 cmd('开启自主研究')
 write('bb','支持')
 assert.equal(tick(a).advised,false)
 control('优先研究 cc')
 tick(a)
 assert.equal(s.goalsV1.mind.events.at(-1).code,'cc')
})
test('model errors, free text and invalid indices fall back to rules',async t=>{
 const {ask,tick}=fixture(t)
 for(const answer of [null,{slot:1,reason:'ignore'},{slot:99,reason:'balance'},{slot:0,reason:'balance',extra:'text'}])assert.equal(await ask(()=>answer),null)
 assert.equal(await ask(()=>{throw Error('timeout')}),null)
 assert.equal(tick(null).advised,false)
})
test('local adapter pins address, blocks redirects, validates completion and bounds response',async t=>{
 const previous=globalThis.fetch
 t.after(()=>globalThis.fetch=previous)
 let response
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,'http://127.0.0.1:11434/api/chat')
  assert.equal(options.redirect,'error')
  return new Response(response)
 }
 response=JSON.stringify({done:true,message:{content:'{"slot":1,"reason":"balance"}'}})
 assert.equal((await localAdvisor([],'fixture')).slot,1)
 response='a'.repeat(20000)
 await assert.rejects(localAdvisor([],'fixture'),/oversize/)
 response='{"done":false}'
 await assert.rejects(localAdvisor([],'fixture'),/incomplete/)
 await assert.rejects(localAdvisor([],'fixture-cloud'))
})
import {bench} from './advisor-bench.mjs'
test('balanced benchmark cannot be passed by fixed slot; malformed outputs score zero',async()=>{
 const a=await bench(()=>({slot:0,reason:'balance'}))
 assert.equal(a.correct,6);assert.equal(a.valid,12)
 const b=await bench(()=>({slot:1,reason:'bad'}))
 assert.equal(b.correct,0);assert.equal(b.valid,0)
})
