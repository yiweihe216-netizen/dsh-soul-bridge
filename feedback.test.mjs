import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {growthEngine} from './growth.mjs'
import {goalTick,writingList,writingVote,researchControl} from './goals.mjs'
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'feedback-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const dir=path.join(root,'材料')
 fs.mkdirSync(dir)
 const state={},now=Date.UTC(2026,10,1),day=86400000,owner='123456',preset='demo'
 const write=(id,n)=>fs.writeFileSync(path.join(dir,id+'.md'),'# 文学研究问题'+id+'？\n支持 | a | 样本甲表现提升'+n+'\n支持 | b | 样本乙表现提升')
 const g=at=>growthEngine(state,owner,at)
 g(now-3*day).ownerInput('开启人格成长')
 for(const i of [2,1])g(now-i*day).signal('文学',1)
 for(const id of ['a','b']){write(id,0);goalTick(root,state,owner,now)}
 const list=(i=0,p=preset)=>writingList(root,state,owner,now+i*day,p)
 const vote=(s,i=0)=>writingVote(root,state,owner,preset,s,now+i*day)
 const change=i=>{write('b',i);goalTick(root,state,owner,now+i*day)}
 return {list,vote,change,state,root,owner,now,g,day}
}
test('two equal topics change order, undo restores exact ranking and self interests stay unchanged',t=>{
 const {list,vote,g,now,state}=setup(t),initial=list(),interests=g(now).view()
 assert.equal(initial.length,2)
 assert.match(initial[0].name,/^a-/)
 assert.ok(vote('选题有用 b').changed)
 assert.match(list()[0].name,/^b-/)
 assert.deepEqual(list(0,'other'),initial)
 assert.deepEqual(g(now).view(),interests)
 assert.ok(!vote('选题有用 b').changed)
 state.growthV2=JSON.parse(JSON.stringify(state.growthV2))
 assert.equal(list()[0].adjust,2)
 vote('撤销选题反馈 b')
 assert.deepEqual(list(),initial)
 vote('选题重复 a')
 assert.match(list()[0].name,/^b-/)
})
test('daily limit, saturation, decay, expiry and pause',t=>{
 const {vote,change,root,state,owner,now,list}=setup(t)
 vote('选题有用 b')
 change(0.1)
 assert.match(vote('选题有用 b',0.1).text,/每天/)
 change(1)
 vote('选题有用 b',1)
 assert.equal(list(1)[0].adjust,3)
 assert.match(vote('查看选题反馈 b',9).text,/\+2/)
 assert.match(vote('查看选题反馈 b',31).text,/调整 0/)
 researchControl(root,state,owner,'暂停专题 b',now)
 assert.match(vote('选题有用 b').text,/不在/)
 assert.equal(list().length,1)
})
test('owner isolation and clearing growth removes vote history',t=>{
 const {root,state,now,g,vote}=setup(t)
 vote('选题有用 b')
 assert.ok(!writingVote(root,state,'654321','demo','选题重复 b',now).changed)
 g(now).ownerInput('清空成长记录')
 assert.equal(state.growthV2,undefined)
})
