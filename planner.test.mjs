import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {growthEngine} from './growth.mjs'
import {goalTick,researchControl,researchPlan,topicBoost} from './goals.mjs'
const init=t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'priority-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const dir=path.join(root,'材料')
 fs.mkdirSync(dir)
 const s={},start=Date.now()-2*86400000
 growthEngine(s,'user',start).ownerInput('开启人格成长')
 for(let i=0;i<2;i++)growthEngine(s,'user',start+i*86400000).signal('文学',1)
 const write=(id,subject='文学',change='')=>fs.writeFileSync(path.join(dir,id+'.md'),'# '+subject+'的研究？\n支持 | a | 示例甲效果明显'+change)
 const tick=()=>goalTick(root,s,'user'),cmd=line=>researchControl(root,s,'user',line).text
 write('book')
 return {root,dir,s,write,tick,cmd}
}
test('new counterexample reopens a prior topic even after reversal',t=>{
 const {write,s,tick,cmd}=init(t)
 tick()
 growthEngine(s,'user').signal('文学',-1)
 write('book','文学','\n反例 | b | 示例乙没有效果')
 assert.match(cmd('查看研究进度'),/新材料存在分歧/)
 assert.equal(tick().to,'证据冲突')
 assert.equal(tick().result,'等待新材料')
})
test('one explicit priority survives restart without becoming a personality trait',t=>{
 const {root,write,s,cmd}=init(t)
 write('math','数学')
 const before=JSON.stringify(s.growthV2)
 cmd('优先研究 math')
 const restored=structuredClone(s)
 goalTick(root,restored,'user')
 assert.equal(researchPlan(root,restored,'user').options.find(x=>x.focus).p.file,'math.md')
 assert.equal(JSON.stringify(restored.growthV2),before)
 assert.equal(topicBoost(researchPlan(root,restored,'user'),'数学'),7)
 assert.equal(topicBoost(researchPlan(root,restored,'user'),'科普'),0)
})
test('pause blocks work and bonus across restart; restore resumes',t=>{
 const {root,s,cmd}=init(t)
 cmd('暂停专题 book')
 const re=JSON.parse(JSON.stringify(s))
 assert.equal(topicBoost(researchPlan(root,re,'user'),'文学'),0)
 assert.equal(goalTick(root,re,'user').result,'等待新材料')
 researchControl(root,re,'user','恢复专题 book')
 assert.equal(goalTick(root,re,'user').result,'建立研究')
})
test('edited output does not block unrelated work; private contents stay out of status',t=>{
 const {root,s,tick,cmd,write}=init(t)
 tick()
 delete s.goalsV1
 const dir=path.join(root,'持续研究')
 fs.writeFileSync(path.join(dir,fs.readdirSync(dir)[0]),'手改文本')
 write('other')
 assert.equal(tick().result,'建立研究')
 const status=cmd('查看研究进度')
 assert.match(status,/草稿已改动/)
 assert.doesNotMatch(status,/手改文本|示例甲/)
})
import {restoreMissingGoal} from './goals.mjs'
test('only recover identical missing generated file once, never overwrite edits or train twice',t=>{
 const {root,s,tick,cmd}=init(t)
 tick()
 const dir=path.join(root,'持续研究'),file=path.join(dir,fs.readdirSync(dir)[0])
 const original=fs.readFileSync(file)
 const restore=()=>restoreMissingGoal(root,s,'user')
 fs.writeFileSync(file,'私人改动')
 assert.equal(restore(),false)
 assert.equal(fs.readFileSync(file,'utf8'),'私人改动')
 fs.unlinkSync(file)
 cmd('暂停专题 book')
 assert.equal(restore(),false)
 cmd('恢复专题 book')
 assert.equal(restore(),true)
 assert.deepEqual(fs.readFileSync(file),original)
 assert.equal(s.goalsV1.history.length,1)
 assert.match(cmd('查看研究进度 book'),/已重建一次/)
 fs.unlinkSync(file)
 assert.equal(restore(),false)
})
test('repair refuses unverified output and changed source',t=>{
 const {root,s,tick,write}=init(t)
 tick()
 const dir=path.join(root,'持续研究')
 fs.unlinkSync(path.join(dir,fs.readdirSync(dir)[0]))
 const job=s.goalsV1.jobs[0],hash=job.outputHash
 delete job.outputHash
 assert.equal(restoreMissingGoal(root,s,'user'),false)
 job.outputHash=hash
 write('book','文学','补充材料')
 assert.equal(restoreMissingGoal(root,s,'user'),false)
 assert.deepEqual(fs.readdirSync(dir),[])
})
