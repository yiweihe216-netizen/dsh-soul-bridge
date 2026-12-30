import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {growthEngine} from './growth.mjs'
import {mindCommand,goalTick,researchPlan,writingList} from './goals.mjs'
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'mind-')),dir=path.join(root,'材料')
 fs.mkdirSync(dir)
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const s={},owner='123456',date=Date.UTC(2026,1,1),at=d=>date+d*86400000
 const g=d=>growthEngine(s,owner,at(d))
 g(-2).ownerInput('开启人格成长');g(-2).signal('经济',1);g(-1).signal('经济',1)
 const cmd=(v,d=0)=>mindCommand(root,s,owner,v,at(d)).text
 const write=(code='x',tag='支持',v=0)=>fs.writeFileSync(path.join(dir,code+'.md'),'# 经济观察？\n支持 | source | 第一组观察'+v+'\n'+tag+' | other | 第二组观察样本')
 const list=d=>writingList(root,s,owner,at(d))
 const tick=(d=0)=>goalTick(root,s,owner,at(d))
 cmd('开启自主研究')
 return {s,owner,root,cmd,write,list,tick,g,at}
}
test('corrected evidence retires obsolete writing item and preserves trace after restart',t=>{
 const {s,root,write,list,tick,cmd,owner,at}=setup(t)
 write();tick()
 const old=list(0)[0];assert.equal(old.form,'条件分析')
 write('x','反例');assert.equal(list(0).length,0)
 tick()
 const current=list(0)[0]
 assert.equal(current.form,'分歧对照');assert.notEqual(current.name,old.name)
 const re=JSON.parse(JSON.stringify(s))
 assert.ok(mindCommand(root,re,owner,'查看自我模型',at(0)).text.includes(current.name))
 assert.ok(!mindCommand(root,re,'654321','查看自我模型',at(0)).text.includes(current.name))
 cmd('暂停自主研究');assert.deepEqual(list(0),[])
})
test('exclusion, restoration, undo and forget cannot recharge budget',t=>{
 const {s,write,tick,cmd}=setup(t)
 for(const id of ['a','b','c'])write(id)
 tick();tick()
 assert.match(cmd('查看自我模型'),/完成 2\/2/)
 cmd('纠正复盘 a');assert.match(cmd('查看自我模型'),/完成 1\/1/)
 cmd('纠正复盘 a');assert.match(cmd('查看自我模型'),/完成 2\/2/)
 cmd('撤销上次复盘');cmd('忘记复盘 a')
 assert.match(cmd('查看自我模型'),/完成 0\/0/)
 assert.ok(!s.goalsV1.mind.events.some(e=>e.code==='a'))
 assert.match(tick().result,/预算/)
 assert.ok(tick(1).task)
 assert.match(cmd('查看自我模型',32),/完成 0\/0/)
})
test('changed file retained, cooldown after failed write and wait for new evidence',t=>{
 const {root,s,owner,at,tick,cmd,write}=setup(t)
 write()
 const item=researchPlan(root,s,owner,at(0)).options[0]
 const dir=path.join(root,'持续研究')
 fs.mkdirSync(dir)
 const file=path.join(dir,item.p.name)
 fs.writeFileSync(file,'独立编辑')
 assert.equal(tick().failed,true)
 assert.equal(tick().mindChanged,undefined)
 assert.match(cmd('查看行动理由'),/等待新版本/)
 write('x','支持',1)
 assert.equal(tick().mindChanged,undefined)
 assert.ok(tick(1).task)
 assert.equal(fs.readFileSync(file,'utf8'),'独立编辑')
})
test('interest reversal abandons stale project and later independent evidence revives it',t=>{
 const {g,tick,cmd,write}=setup(t)
 write();tick()
 for(let d=1;d<=3;d++)g(d).signal('经济',-1)
 write('x','反例')
 assert.match(cmd('查看行动理由',15),/放弃追踪/)
 assert.equal(tick(15).task,undefined)
 for(let d=16;d<=18;d++)g(d).signal('经济',1)
 assert.ok(tick(18).task)
})
test('pause remains available when an invalid local file prevents planning',t=>{
 const {root,cmd,list}=setup(t)
 fs.writeFileSync(path.join(root,'材料','bad.md'),'未整理')
 assert.match(cmd('暂停自主研究'),/已记录/)
 assert.deepEqual(list(0),[])
})
