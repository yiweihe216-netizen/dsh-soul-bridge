// Offline fixture only. Supply a trusted, extracted QQ.30 package.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {captureClip} from './clips.mjs'
import {think} from './think.mjs'
import {beliefBook} from './beliefs.mjs'
import {replay} from './contract.mjs'
const old=n=>import(pathToFileURL(path.resolve(process.argv[2],n+'.mjs')))
const legacy=await old('beliefs'),writer=await old('think')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'upgrade-views-')),owner='123456'
try{
 Object.assign(process.env,{DSH_QQ_CLIPS_DIR:root,DSH_VIEW_OWNER:owner,DSH_THINK_REVISIT:'1',DSH_VIEW_PRESET:'qq-girlfriend'})
 const citations=['文学甲组练习后成绩上升','文学乙组练习后成绩下降'].map((quote,i)=>({ref:captureClip(root,owner,'private:'+owner,'https://www.bilibili.com/video/av'+(10000+i),{subtitle:quote}).ref,quote}))
 fs.mkdirSync(path.join(root,'材料'))
 fs.writeFileSync(path.join(root,'材料','study.md'),'# 文学研究？\n'+citations.map(({ref,quote},i)=>(i?'反例':'支持')+' | '+ref+' | '+quote).join('\n'))
 const draft=claim=>({claim,paragraph:'分组条件不清楚',limit:'缺乏原始数据',test:'确认原始资料',citations})
 const review={verdict:'pass',reason:'需要保留分歧',challenge:'两组起点是否一致'}
 await writer.think(root,'old',async i=>i?review:draft('旧结论未经版本约束'),'study.md')
 const folder=path.join(root,'观点候选'),first=fs.readdirSync(folder)[0],prior=legacy.beliefBook(root,owner)
 prior.accept(first,prior.inspect(first).token,'旧版合成审核')
 assert.equal(prior.trace('study',root).bonus,1)
 const book=beliefBook(root,owner)
 assert.equal(book.trace('study',root).bonus,0)
 assert.match((await replay(root,{text:'查看当前观点 study'}))[0].body,/暂停展示/)
 console.log('PASS legacy claim visible only in history, no ranking bonus')
 const requests=[]
 await think(root,'fresh',async(i,input)=>{requests.push(input);return i?review:draft('新版结论保留分歧')},'study.md')
 assert.equal(requests.length,2)
 assert.equal(JSON.stringify(requests).includes('旧结论未经版本约束'),false)
 console.log('PASS no stale text in either model request')
 const second=fs.readdirSync(folder).find(n=>n!==first)
 book.accept(second,book.inspect(second).token,'新版重新核对')
 assert.equal(book.trace('study',root).bonus,1)
 book.withdraw('study',2,'撤回新版结论')
 assert.throws(()=>book.restore('study',1,3,'尝试恢复旧稿'),/未绑定/)
 assert.match((await replay(root,{text:'查看当前观点 study'}))[0].body,/已撤回/)
 assert.equal(book.read('study').length,3)
 console.log('PASS re-review, withdrawal, denied unbound restoration, 3 events intact')
}finally{fs.rmSync(root,{recursive:true,force:true})}
