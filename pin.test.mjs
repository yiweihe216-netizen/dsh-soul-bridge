import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {captureClip} from './clips.mjs'
import {think} from './think.mjs'
for(const stage of [0,1])test('changing context with identical quote prevents publication at stage '+stage,async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'clip-pin-'))
 process.env.DSH_QQ_CLIPS_DIR=root
 t.after(()=>{delete process.env.DSH_QQ_CLIPS_DIR;fs.rmSync(root,{recursive:true,force:true})})
 const save=(id,subtitle)=>captureClip(root,'123456','private:123456','https://www.bilibili.com/video/av'+id,{subtitle})
 const citations=['文学甲组练习后成绩上升','文学乙组练习后成绩下降'].map((quote,i)=>({ref:save(10000+i,quote).ref,quote}))
 fs.mkdirSync(path.join(root,'材料'))
 fs.writeFileSync(path.join(root,'材料','study.md'),'# 文学研究？\n'+citations.map(({ref,quote},i)=>(i?'反例':'支持')+' | '+ref+' | '+quote).join('\n'))
 let calls=0
 await assert.rejects(think(root,'demo',async i=>{
  calls++
  if(i===stage){
   const {quote}=citations[0]
   fs.unlinkSync(path.join(root,'未核摘录',save(10000,quote).name))
   save(10000,'下列结论有误，已更正：'+quote)
  }
  return i?{verdict:'pass',reason:'需要保留分歧',challenge:'两组起点是否一致'}:{claim:'成绩方向不同',paragraph:'分组条件不清楚',limit:'缺乏原始数据',test:'确认原始资料',citations}
 },'study.md'),/摘录版本变化/)
 assert.equal(calls,stage+1)
 assert.deepEqual(fs.readdirSync(path.join(root,'观点候选')),[])
})
