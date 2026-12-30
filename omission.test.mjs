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
test('uncited third counterexample cancels ranking bonus despite two exact matches',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'trace-')),owner='123456',s={}
 t.after(()=>{fs.rmSync(root,{recursive:true,force:true});for(const k of ['DSH_QQ_TRACE','DSH_QQ_VIEWS_DIR','DSH_QQ_CLIPS_DIR'])delete process.env[k]})
 Object.assign(process.env,{DSH_QQ_TRACE:'1',DSH_QQ_VIEWS_DIR:root,DSH_QQ_CLIPS_DIR:root})
 const save=(id,text)=>captureClip(root,owner,'private:'+owner,'https://www.bilibili.com/video/av'+id,{subtitle:text})
 const citations=['文学甲组练习后成绩上升','文学乙组练习后成绩下降'].map((quote,i)=>({ref:save(10000+i,quote).ref,quote}))
 const dir=path.join(root,'材料');fs.mkdirSync(dir)
 const file=path.join(dir,'study.md')
 fs.writeFileSync(file,'# 文学研究？\n'+citations.map(({ref,quote},i)=>(i?'反例':'支持')+' | '+ref+' | '+quote).join('\n')+'\n反例 | missing | 文学丙组练习后成绩无变化')
 growthEngine(s,owner).ownerInput('开启人格成长')
 for(const i of [2,1])growthEngine(s,owner,Date.now()-i*86400000).signal('文学',1)
 goalTick(root,s,owner)
 const bonus=()=>writingList(root,s,owner)[0].traceBonus
 await think(root,'demo',async i=>i?{verdict:'pass',reason:'需要保留分歧',challenge:'两组起点是否一致'}:{claim:'成绩方向不同',paragraph:'分组条件不清楚',limit:'缺乏原始数据',test:'确认原始资料',citations},'study.md')
 const name=fs.readdirSync(path.join(root,'观点候选'))[0],book=beliefBook(root,owner)
 assert.equal(bonus(),0)
 book.accept(name,book.inspect(name).token,'检查两组摘录')
 assert.equal(book.trace("study",root).matched,true)
 assert.equal(bonus(),0)
 assert.match(book.layers('study',root),/反例未覆盖/)
 assert.match(book.trace('study',root).text,/遗漏反例 1/)
})
