import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {goalTick,goalSummary} from './goals.mjs'
import {growthEngine} from './growth.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'local-goal-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const input=path.join(root,'材料')
 fs.mkdirSync(input)
 const file=path.join(input,'test.md')
 fs.writeFileSync(file,'# 语言学习与文学的关系？\n支持 | a | 合成资料甲')
 const s={},start=Date.now()-86400000
 growthEngine(s,'a',start).ownerInput('开启人格成长')
 growthEngine(s,'a',start).signal('文学',1)
 return {root,file,s,out:path.join(root,'持续研究')}
}
test('no interest from feedback; preserves human drafts, retry after interrupted commit',t=>{
 const {root,file,s,out}=setup(t)
 growthEngine(s,'a').ownerInput('少讲理论')
 assert.equal(goalTick(root,s,'a').result,'等待新材料')
 growthEngine(s,'a').signal('文学',1)
 const old=structuredClone(s)
 assert.equal(goalTick(root,s,'a').result,'建立研究')
 assert.equal(goalTick(root,old,'a').result,'建立研究')
 assert.equal(fs.readdirSync(out).length,1)
 const saved=JSON.parse(JSON.stringify(old))
 assert.equal(goalTick(root,saved,'a').result,'等待新材料')
 fs.appendFileSync(file,'\n反例 | b | 合成资料乙')
 assert.equal(goalTick(root,saved,'a').to,'证据冲突')
 assert.equal(fs.readdirSync(out).length,2)
 assert.equal(goalSummary(saved,'b',root),'')
 assert.ok(!JSON.stringify(saved.goalsV1).includes('合成'))
 assert.match(goalSummary(saved,'a',root),/核对分歧/)
 const changed=fs.readdirSync(out).find(n=>fs.readFileSync(path.join(out,n),'utf8').includes('合成资料乙'))
 fs.writeFileSync(path.join(out,changed),'人工修改')
 assert.throws(()=>goalTick(root,s,'a'),/Conflicting/)
 assert.equal(fs.readFileSync(path.join(out,changed),'utf8'),'人工修改')
})
test('pause, owner switch and growth reversal cancel eligibility',t=>{
 const {s,root}=setup(t)
 growthEngine(s,'a').signal('文学',1)
 assert.equal(goalTick(root,s,'b').result,'未启用成长')
 growthEngine(s,'a').ownerInput('暂停人格成长')
 assert.equal(goalTick(root,s,'a').result,'未启用成长')
 growthEngine(s,'a').ownerInput('开启人格成长')
 growthEngine(s,'a').ownerInput('撤销上次成长')
 assert.equal(goalTick(root,s,'a').result,'等待新材料')
})
test('one job per tick, conflicting evidence before one-sided notes',t=>{
 const {s,root,file}=setup(t)
 growthEngine(s,'a').signal('文学',1)
 fs.writeFileSync(path.join(path.dirname(file),'other.md'),'# 文学阅读？\n支持 | x | 虚构点一\n反例 | y | 虚构点二')
 assert.equal(goalTick(root,s,'a').to,'证据冲突')
 assert.equal(goalTick(root,s,'a').to,'材料不足')
 assert.equal(goalTick(root,s,'a').result,'等待新材料')
})
