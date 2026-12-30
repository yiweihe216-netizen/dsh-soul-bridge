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
import {goalTick,researchControl,syncWriting,writingQueue} from './goals.mjs'
import {growthEngine} from './growth.mjs'
function creative(t){
 const f=setup(t),s={},owner='123456',preset='qq-girlfriend'
 growthEngine(s,owner).ownerInput('开启人格成长')
 const cmd=x=>researchControl(f.root,s,owner,x+' sample')
 cmd('优先研究')
 fs.rmSync(f.dir,{recursive:true})
 goalTick(f.root,s,owner)
 const sync=()=>syncWriting(f.root,s,owner,preset)
 process.env.DSH_QQ_WRITING='1';process.env.DSH_VIEW_OWNER=owner
 t.after(()=>{delete process.env.DSH_QQ_WRITING;delete process.env.DSH_VIEW_OWNER})
 return {...f,s,owner,preset,cmd,sync}
}
test('scoped writing queue expires and respects holds',t=>{
 const {root,owner,preset,sync,cmd}=creative(t)
 assert.equal(sync()[0].form,'分歧对照')
 assert.deepEqual(writingQueue(root,owner,'other'),[])
 assert.deepEqual(writingQueue(root,'654321',preset),[])
 assert.deepEqual(writingQueue(root,owner,preset,Date.now()+1300000),[])
 cmd('暂停专题')
 assert.deepEqual(sync(),[])
})
test('pause during creation blocks review and publication',async t=>{
 const {root,sync,cmd,out}=creative(t)
 sync()
 await assert.rejects(think(root,'demo',async(i,input)=>{
  assert.equal(i,0);assert.match(input.writingBrief,/对照短文/)
  cmd('暂停专题');sync();return draft
 }),/清单已变化/)
 assert.deepEqual(fs.readdirSync(out),[])
})
test('interest selects an article once, switches form after counterexample',async t=>{
 const {root,sync,s,owner,cmd,file,out}=creative(t)
 cmd('取消优先')
 assert.deepEqual(sync(),[])
 for(let i=2;i>=1;i--)growthEngine(s,owner,Date.now()-86400000*i).signal('练习',1)
 fs.writeFileSync(file,sample.replace('反例','支持'))
 goalTick(root,s,owner)
 assert.equal(sync()[0].form,'条件分析')
 const briefs=[]
 const run=()=>think(root,'demo',async(i,input)=>{if(!i)briefs.push(input.writingBrief);return i?review:draft})
 await run();await run()
 fs.writeFileSync(file,sample)
 goalTick(root,s,owner);sync()
 await run()
 assert.equal(briefs.length,2)
 assert.match(briefs[0],/条件分析/);assert.match(briefs[1],/对照短文/)
 assert.equal(fs.readdirSync(out).length,2)
})
import {ledger} from './outcomes.mjs'
function learning(t){
 const f=setup(t)
 process.env.DSH_VIEW_OWNER='123456'
 process.env.DSH_THINK_LEARN='1'
 t.after(()=>{delete process.env.DSH_VIEW_OWNER;delete process.env.DSH_THINK_LEARN})
 return {...f,history:ledger(f.root)}
}
test('invalid quote changes next prompt, preserves strict checks and records paired outcomes',async t=>{
 const {root,history}=learning(t)
 let calls=0
 const run=()=>think(root,'offline',async(i,input)=>{
  calls++
  if(i)return review
  return input.citationGuide?draft:{...draft,citations:[draft.citations[0],{ref:'second',quote:'编造的私人内容'}]}
 })
 await assert.rejects(run(),/引文不在/)
 assert.equal(calls,1)
 assert.equal(await run(),'待人工审阅')
 assert.equal(calls,3)
 const rows=history.report()
 assert.equal(rows.length,2)
 assert.ok(rows.some(r=>r.前次==='引用不符'&&r.策略==='逐字引用'&&r.结果==='待人工审阅'))
 assert.doesNotMatch(JSON.stringify(rows),/私人内容|平均成绩|123456/)
 process.env.DSH_VIEW_OWNER='999999'
 assert.deepEqual(ledger(root).report(),[])
})
test('three malformed attempts stop further calls without relaxing checks',async t=>{
 const {root,history}=learning(t)
 let calls=0
 const run=()=>think(root,'demo',async(i,input)=>{calls++;if(calls>1)assert.ok(input.formatGuide);return {}})
 for(let i=0;i<3;i++)await assert.rejects(run(),/字段/)
 assert.match(await run(),/冷却/)
 assert.equal(calls,3)
 assert.equal(history.report().length,3)
})
test('failure cooldown survives reopening and review errors are separate',async t=>{
 const {root,history}=learning(t)
 const run=()=>think(root,'fixture',async i=>{if(i)throw Error('test');return draft})
 await assert.rejects(run(),/test/)
 assert.match(await run(),/冷却/)
 const row=history.report()[0]
 assert.equal(row.结果,'复核调用失败')
 const now=Date.parse(row.时间)
 assert.equal(ledger(root).next(row.任务,now+900001).strategy,'常规')
 history.save(row.任务,'常规','复核调用失败',now+900001)
 assert.ok(history.next(row.任务,now+2000000).wait)
 assert.ok(!history.next(row.任务,now+4600000).wait)
})
test('insufficient sources are not failures and stale generations do not train',async t=>{
 const {root,file,history}=learning(t)
 fs.writeFileSync(file,sample.split('\n').slice(0,2).join('\n'))
 assert.match(await think(root,'demo',()=>assert.fail(),'sample.md'),/材料不足/)
 fs.writeFileSync(file,sample)
 await assert.rejects(think(root,'demo',async i=>{
  if(!i)return draft
  fs.appendFileSync(file,'\n支持 | x | 新增材料改变版本')
  return review
 }),/资料已改变/)
 assert.deepEqual(history.report(),[])
})
