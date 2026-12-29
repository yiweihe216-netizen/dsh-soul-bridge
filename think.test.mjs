import {think,loopback} from './think.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import {localStudy} from './study.mjs'
const sample='# 练习是否改善表现？\n支持 | first | 小组甲的平均成绩提高。\n反例 | second | 小组乙的平均成绩下降。\n待核 | third | 绝对不要发给模型。'
const draft={claim:'结果可能依赖于分组条件。',paragraph:'两组的平均成绩方向不同，现有信息无法确定具体原因。',limit:'缺少分组细节。',test:'控制学习时长后再测试。',citations:[{ref:'first',quote:'小组甲的平均成绩提高'},{ref:'second',quote:'小组乙的平均成绩下降'}]}
const review={verdict:'pass',reason:'未对两组差异做确定的因果解释。',challenge:'两组在学习前的基线是否相同？'}
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'think-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.mkdirSync(path.join(root,'材料'))
 const file=path.join(root,'材料','sample.md')
 fs.writeFileSync(file,sample)
 const dir=path.join(root,'持续研究')
 fs.mkdirSync(dir)
 fs.writeFileSync(path.join(dir,localStudy(root)[0].name),'mock')
 return {root,file,dir,out:path.join(root,'观点候选')}
}
async function serve(t,cb){
 const server=http.createServer(cb)
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 t.after(()=>{server.closeAllConnections();server.close()})
 return loopback('fixture',server.address().port,3000)
}
test('two requests through loopback HTTP, pending material excluded, repeat skipped',async t=>{
 const {root,out}=setup(t)
 let count=0
 const ask=await serve(t,async(req,res)=>{
  const data=[]
  for await(const b of req)data.push(b)
  const body=Buffer.concat(data).toString()
  assert.equal(req.url,'/api/chat')
  assert.ok(!body.includes('绝对不要发给模型'))
  assert.ok(!body.includes(root))
  res.end(JSON.stringify({message:{content:JSON.stringify(count++?review:draft)}}))
 })
 assert.equal(await think(root,'fixture',ask),'待人工审阅')
 await think(root,'fixture',ask)
 assert.equal(count,2);assert.equal(fs.readdirSync(out).length,1)
})
test('forged ref, fabricated quote and omitted counterexample rejected',async t=>{
 const {root,out,file}=setup(t)
 for(const patch of [{ref:'third'},{quote:'完全不存在的片段'}]){
  const d=structuredClone(draft)
  Object.assign(d.citations[0],patch)
  await assert.rejects(think(root,'fixture',async()=>d,'sample.md'),/引文/)
 }
 fs.appendFileSync(file,'\n支持 | fourth | 小组丙的平均成绩提高。')
 const d=structuredClone(draft)
 d.citations[1]={ref:'fourth',quote:'小组丙的平均成绩提高'}
 await assert.rejects(think(root,'fixture',async()=>d,'sample.md'),/反向/)
 assert.deepEqual(fs.readdirSync(out),[])
})
test('changed input stops commit; no lock remains',async t=>{
 const {root,file,out}=setup(t)
 await assert.rejects(think(root,'fixture',async i=>{
  if(!i)return draft
  fs.appendFileSync(file,'\n支持 | add | 另一条观察')
  return review
 }),/改变/)
 assert.deepEqual(fs.readdirSync(out),[])
})
test('one writer, revision label, retain manual edits',async t=>{
 const {root,out}=setup(t)
 let calls=0
 const run=()=>think(root,'fixture',async i=>{calls++;return i?{...review,verdict:'revise'}:draft})
 const answers=await Promise.all([run(),run()])
 assert.ok(answers.includes('退回修改'));assert.equal(calls,2)
 const f=path.join(out,fs.readdirSync(out)[0])
 fs.writeFileSync(f,'人工改稿')
 await run();assert.equal(fs.readFileSync(f,'utf8'),'人工改稿')
})
test('no requests on one source or no current goal',async t=>{
 const {root,dir,file}=setup(t)
 fs.rmSync(dir,{recursive:true})
 assert.equal(await think(root,'fixture',assert.fail),'暂无合格材料')
 fs.writeFileSync(file,sample.split('\n').slice(0,2).join('\n'))
 assert.equal(await think(root,'fixture',assert.fail,'sample.md'),'暂无合格材料')
})
test('no redirects to other endpoints or malformed response',async t=>{
 const {root}=setup(t)
 for(const status of [302,200]){
  const ask=await serve(t,(_,res)=>{res.writeHead(status,{location:'http://127.0.0.1:1/other'});res.end('bad')})
  await assert.rejects(think(root,'fixture',ask))
 }
 assert.throws(()=>loopback('sample-cloud'))
})
test('failed first task does not starve the next topic',async t=>{
 const {root,dir,file}=setup(t)
 fs.writeFileSync(path.join(path.dirname(file),'z.md'),sample.replace('练习','其他练习'))
 for(const p of localStudy(root))fs.writeFileSync(path.join(dir,p.name),'mock')
 const {rotate}=await import('./think.mjs')
 const next=rotate(async(step,data)=>{
  if(data.question==='练习是否改善表现？')throw Error('simulated')
  return step?review:draft
 })
 await assert.rejects(next(root,'fixture'),/simulated/)
 assert.equal(await next(root,'fixture'),'待人工审阅')
})
