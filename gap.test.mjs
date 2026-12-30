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
 return {root,state,owner,now,cmd,tick,g,write,view:(d=0)=>cmd('查看自主目标',d),restart:()=>{state=JSON.parse(JSON.stringify(state))},ctrl:line=>researchControl(root,state,owner,line,now),memory:()=>state.goalsV1.mind.inquiry}
}
import {gapSearch,gapPlan,gapReport} from './gap.mjs'
test('public allowlist, counterexample, reserve before call, dedup, cooldown, purge',async t=>{
 const {root,state,owner,now,cmd,tick,write}=setup(t)
 const args=[root,state,owner]
 write('demo','支持 | a | 私密材料内容')
 cmd('开启自主提问');tick();tick()
 assert.deepEqual(gapPlan(...args,'科学',now),[])
 let saved=0
 const search=async input=>{
  assert.equal(saved,1)
  assert.equal(input.query,'文学 反例 局限')
  return {sources:['https://tieba.baidu.com/p/123456?x=y','https://tieba.baidu.com/p/123456','https://example.org'].map(url=>({title:'文学私密',url}))}
 }
 const run=at=>gapSearch(...args,'文学',search,()=>++saved,()=>true,at)
 assert.equal(await run(now),true)
 assert.equal(saved,2)
 const report=gapReport(...args,'文学',now)
 assert.match(report,/待核线索/)
 assert.doesNotMatch(report,/私密|example|x=y/)
 assert.equal(report.match(/https/g).length,1)
 assert.equal(await run(now+86400000),false)
 cmd('清空自主提问');assert.equal(state.goalsV1.mind.lookups,undefined)
})
test('failed save blocks call and pause discards returning results',async t=>{
 const {root,state,owner,now,cmd,tick}=setup(t)
 cmd('开启自主提问');tick();tick()
 const run=(fn,save)=>gapSearch(root,state,owner,'文学',fn,save,()=>true,now)
 let count=0
 await run(()=>count++,()=>false)
 assert.equal(count,0)
 assert.equal(await run(()=>{cmd('暂停自主提问');return {sources:[]}},()=>true),false)
 assert.deepEqual(state.goalsV1.mind.lookups[0].urls,[])
})
import {captureClip} from './clips.mjs'
import {readingReview,readingText} from './gap.mjs'
test('read only intact linked local clips, exclude comments and deduplicate',async t=>{
 const {root,state,owner,now,cmd,tick}=setup(t)
 cmd('开启自主提问');tick();tick()
 const urls=['https://www.bilibili.com/video/av123456','https://www.douyin.com/video/123456','https://tieba.baidu.com/p/123456']
 const save=(i,data)=>captureClip(root,owner,'private:'+owner,urls[i],data,true)
 const a=save(0,{subtitle:'文学欣赏方法存在局限。',comments:['文学私人评论']})
 save(1,{caption:'文学欣赏方法存在局限。'})
 save(2,{body:'文学实验使用多个样本。'})
 const read=()=>readingReview(root,state,owner,'文学',root,now)
 assert.deepEqual(read(),[])
 await gapSearch(root,state,owner,'文学',async()=>({sources:urls.map(url=>({url,title:'文学材料'}))}),()=>true,()=>true,now)
 assert.equal(read().length,2)
 assert.match(readingText(read()),/核查适用边界/)
 assert.match(readingText(read()),/核查研究方法/)
 assert.doesNotMatch(readingText(read()),/评论|文学欣赏/)
 fs.appendFileSync(path.join(root,'未核摘录',a.name),'修改')
 assert.ok(!read().some(x=>x.name===a.name))
 cmd('暂停自主提问');assert.deepEqual(read(),[])
})
