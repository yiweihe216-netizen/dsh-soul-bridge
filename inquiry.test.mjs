import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import test from 'node:test'
import {growthEngine} from './growth.mjs'
import {initiativeControl,inquiryTick,mindCommand,researchControl} from './goals.mjs'
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'inquiry-')),owner='123456',now=Date.UTC(2026,11,1),day=86400000
 fs.mkdirSync(path.join(root,'材料'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 let state={}
 const g=(d=0)=>growthEngine(state,owner,now+d*day)
 g(-2).ownerInput('开启人格成长')
 g(-2).signal('文学',1);g(-1).signal('文学',1)
 mindCommand(root,state,owner,'开启自主研究',now)
 const cmd=(line,d=0,id=owner)=>initiativeControl(root,state,id,line,now+day*d).text
 const tick=(d=0)=>inquiryTick(root,state,owner,now+day*d)
 const write=(code,body)=>fs.writeFileSync(path.join(root,'材料',code+'.md'),'# 文学研究？\n'+body)
 return {cmd,tick,g,write,view:(d=0)=>cmd('查看自主目标',d),restart:()=>{state=JSON.parse(JSON.stringify(state))},ctrl:line=>researchControl(root,state,owner,line,now),memory:()=>state.goalsV1.mind.inquiry}
}
test('new goal without a file survives restart and reopens after independent counterexample',t=>{
 const {cmd,tick,write,view,restart}=setup(t)
 assert.equal(tick(),false)
 cmd('开启自主提问');assert.ok(tick())
 assert.match(view(),/待检索/)
 restart();assert.ok(tick());assert.match(view(),/等待材料/)
 write('first','支持 | a | 甲组文学测验提高\n待核 | p | 未核内容')
 assert.equal(tick(),false);assert.ok(tick(1))
 assert.match(view(1),/等待另一方/)
 write('second','反例 | b | 乙组测验下降')
 assert.ok(tick(1));assert.match(view(1),/first.md \/ a ↔ second.md \/ b/)
 assert.doesNotMatch(view(1),/未核内容|甲组|乙组/)
 assert.equal(tick(2),false)
 write('second','待核 | b | 尚未核对')
 assert.ok(tick(2));assert.doesNotMatch(view(2),/second.md/)
})
test('same text and same source are not counted as independent evidence',t=>{
 const {cmd,tick,write,view}=setup(t)
 write('a','支持 | x | 相同描述')
 write('b','反例 | y | 相同描述。')
 cmd('开启自主提问');tick();tick()
 assert.match(view(),/来源可能重复/)
 write('b','反例 | x | 另一个描述')
 tick(1);assert.match(view(1),/来源可能重复/)
})
test('owner isolation, topic pause, clear and daily allowance survive reload',t=>{
 const {cmd,tick,write,view,restart,ctrl,g,memory}=setup(t)
 write('a','支持 | x | 合成描述')
 cmd('开启自主提问');tick();ctrl('暂停专题 a')
 assert.equal(tick(),false)
 assert.match(view(),/关联专题暂停/)
 assert.doesNotMatch(cmd('查看自主目标',0,'654321'),/文学/)
 ctrl('恢复专题 a');tick()
 cmd('清空自主提问');restart();cmd('开启自主提问')
 assert.equal(tick(),false)
 assert.ok(tick(1));cmd('暂停自主提问',1)
 assert.equal(tick(1),false)
 g(1).ownerInput('清空成长记录')
 assert.equal(memory(),undefined)
})
