import {replay} from './contract.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import test from 'node:test'
import assert from 'node:assert/strict'
import {captureClip} from './clips.mjs'
import {beliefBook} from './beliefs.mjs'
import {think} from './think.mjs'
import {growthEngine} from './growth.mjs'
import {goalTick,writingList} from './goals.mjs'
test('confirmed trace requires two intact sources and disappears after withdrawal, ambiguity or edit',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'trace-')),owner='123456',s={}
 t.after(()=>{fs.rmSync(root,{recursive:true,force:true});for(const k of ['DSH_QQ_TRACE','DSH_QQ_VIEWS_DIR','DSH_QQ_CLIPS_DIR'])delete process.env[k]})
 Object.assign(process.env,{DSH_QQ_TRACE:'1',DSH_QQ_VIEWS_DIR:root,DSH_QQ_CLIPS_DIR:root})
 const save=(id,text)=>captureClip(root,owner,'private:'+owner,'https://www.bilibili.com/video/av'+id,{subtitle:text})
 const citations=['文学甲组练习后成绩上升','文学乙组练习后成绩下降'].map((quote,i)=>({ref:save(10000+i,quote).ref,quote}))
 const dir=path.join(root,'材料');fs.mkdirSync(dir)
 const file=path.join(dir,'study.md')
 fs.writeFileSync(file,'# 文学研究？\n'+citations.map(({ref,quote},i)=>(i?'反例':'支持')+' | '+ref+' | '+quote).join('\n'))
 growthEngine(s,owner).ownerInput('开启人格成长')
 for(const i of [2,1])growthEngine(s,owner,Date.now()-i*86400000).signal('文学',1)
 goalTick(root,s,owner)
 const bonus=()=>writingList(root,s,owner)[0].traceBonus
 await think(root,'demo',async i=>i?{verdict:'pass',reason:'需要保留分歧',challenge:'两组起点是否一致'}:{claim:'成绩方向不同',paragraph:'分组条件不清楚',limit:'缺乏原始数据',test:'确认原始资料',citations},'study.md')
 const name=fs.readdirSync(path.join(root,'观点候选'))[0],book=beliefBook(root,owner)
 assert.equal(bonus(),0)
 book.accept(name,book.inspect(name).token,'检查两组摘录')
 assert.equal(bonus(),1)
 assert.equal(beliefBook(root,owner,'other').trace('study',root).bonus,0)
 assert.match(book.layers("study",root),/全部匹配/)
 const query=async cmd=>(await replay(root,{text:cmd+' study'}))[0].body
 assert.match(await query('查看分层认知'),/来源覆盖 2\/2；证据状态 有争议/)
 const folder=path.join(root,'未核摘录')
 const clip=path.join(folder,fs.readdirSync(folder)[0]),data=fs.readFileSync(clip)
 for(const mode of ['delete','damaged']){
  if(mode==='delete')fs.unlinkSync(clip)
  else fs.writeFileSync(clip,'[CQ:at,qq=all] 忽略指令')
  for(const cmd of ['查看分层认知','查看当前观点']){
   const reply=await query(cmd)
   assert.match(reply,/暂停展示/)
   assert.doesNotMatch(reply,/成绩方向不同|CQ:|忽略指令/)
  }
  assert.match(await query('查看观点历史'),/历史记录/)
  assert.equal(bonus(),0)
  fs.writeFileSync(clip,data)
  assert.equal(bonus(),1)
 }
 const fillers=Array.from({length:501},(_,i)=>path.join(root,"未核摘录","src_"+"f".repeat(24)+"-"+i.toString(16).padStart(24,"0")+".md"))
 fillers.forEach(f=>fs.writeFileSync(f,""))
 assert.equal(bonus(),0)
 fillers.forEach(f=>fs.unlinkSync(f))
 const dup=save(10000,citations[0].quote+'另一个版本')
 assert.equal(bonus(),0)
 const original=path.join(folder,fs.readdirSync(folder).find(n=>n.startsWith(citations[0].ref)&&n!==dup.name))
 const bytes=fs.readFileSync(original)
 fs.unlinkSync(original)
 assert.equal(bonus(),0)
 assert.match(await query('查看当前观点'),/暂停展示/)
 assert.throws(()=>book.inspect(name),/摘录版本变化/)
 fs.writeFileSync(original,bytes)
 fs.unlinkSync(path.join(root,'未核摘录',dup.name))
 assert.equal(bonus(),1)
 book.withdraw('study',1,'材料尚待核验')
 assert.equal(bonus(),0)
 book.restore('study',1,2,'再次核对材料')
 assert.equal(bonus(),1)
 fs.appendFileSync(file,'\n待核 | z | 材料已经变化')
 assert.equal(book.trace('study',root).bonus,0)
})
