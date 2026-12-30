import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {prepare} from './belief-fixture.mjs'
import {beliefBook} from './beliefs.mjs'
const create=t=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'views-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root}
test('candidate not active until approved; stale evidence; audit and withdrawal',async t=>{
 const root=create(t),{book,name}=await prepare(root)
 assert.match(book.report('reading'),/暂无确认/)
 const {token}=book.inspect(name)
 book.accept(name,token,'核对两个样本')
 assert.match(book.report('reading'),/得分均有提高/)
 const second=await prepare(root,2)
 assert.match(book.report('reading'),/待复核/)
 assert.throws(()=>book.inspect(name),/变化/)
 book.accept(second.name,book.inspect(second.name).token,'加入迁移反例')
 assert.match(book.report('reading'),/方向不一致/)
 assert.match(book.report('reading',true),/核对两个样本/)
 assert.throws(()=>book.withdraw('reading',1,'错误版本号'))
 book.withdraw('reading',2,'尚未核对题型')
 assert.match(beliefBook(root,'123456').report('reading'),/已撤回/)
})
test('owner and preset isolation plus no replay of approvals',async t=>{
 const root=create(t),{book,name}=await prepare(root)
 const {token}=book.inspect(name)
 book.accept(name,token,'抽查两份摘要')
 assert.throws(()=>book.accept(name,token,'重复执行确认'))
 for(const b of [beliefBook(root,'999999'),beliefBook(root,'123456','beta')]){
  assert.match(b.report('reading'),/暂无确认/)
  assert.throws(()=>b.accept(name,token,'错误角色操作'))
 }
})
test('review code tied to exact text; forged quote caught',async t=>{
 const {book,name,file}=await prepare(create(t))
 const {token}=book.inspect(name)
 const rewrite=(a,b)=>fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(a,b))
 rewrite('均有提高','大幅提高')
 assert.throws(()=>book.accept(name,token,'内容已被改动'),/失效/)
 rewrite('样本甲在练习后得分增加','不存在的原话')
 assert.throws(()=>book.inspect(name),/来源/)
})
test('revise verdict cannot be accepted',async t=>{
 const {book,name}=await prepare(create(t),1,'123456','revise')
 assert.throws(()=>book.inspect(name),/退回/)
})
test('history corruption fails closed; no path traversal',async t=>{
 const root=create(t),{book,name}=await prepare(root)
 book.accept(name,book.inspect(name).token,'检查第一版证据')
 const dir=path.join(root,fs.readdirSync(root).find(n=>n.startsWith('.qq-views-')))
 const file=path.join(dir,fs.readdirSync(dir)[0])
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('检查第一版证据','被修改'))
 assert.throws(()=>book.report('reading'),/校验/)
 assert.throws(()=>book.read('../reading'))
})
test('prior view is limited to second pass and does not enter draft prompt',async t=>{
 const root=create(t),{book,name}=await prepare(root)
 book.accept(name,book.inspect(name).token,'核对原始材料')
 const {think}=await import('./think.mjs')
 const calls=[]
 process.env.DSH_VIEW_OWNER='123456';process.env.DSH_THINK_REVISIT='1'
 try{
  await assert.rejects(think(root,'different',async(i,input)=>{
   calls.push(input)
   if(i)throw Error('test stop')
   return {claim:'可能有所提高',paragraph:'只是小样本现象',limit:'仍需增加样本',test:'增加分组比较',citations:[{ref:'first',quote:'样本甲在练习后得分增加'},{ref:'other',quote:'样本乙在练习后得分增加'}]}
  },'reading.md'),/test stop/)
  assert.equal(calls[0].previous,undefined)
  assert.equal(calls[1].previous.revision,1)
  assert.equal(calls[1].previous.reason,undefined)
 }finally{delete process.env.DSH_VIEW_OWNER;delete process.env.DSH_THINK_REVISIT}
})
test('pending-only source edit invalidates the old version and allows a new draft',async t=>{
 const root=create(t),{name,book}=await prepare(root)
 const file=path.join(root,'材料','reading.md')
 fs.appendFileSync(file,'\n待核 | extra | 新增待核材料')
 assert.throws(()=>book.inspect(name),/变化/)
 const {think}=await import('./think.mjs')
 const result=await think(root,'demo',async(i,input)=>{
  assert.ok(!JSON.stringify(input).includes('新增待核材料'))
  return i?{verdict:'pass',reason:'观察方向一致',challenge:'效果是否稳定？'}:{claim:'可能有所提高',paragraph:'只是小样本现象',limit:'仍需增加样本',test:'增加分组比较',citations:[{ref:'first',quote:'样本甲在练习后得分增加'},{ref:'other',quote:'样本乙在练习后得分增加'}]}
 },'reading.md')
 assert.equal(result,'待人工审阅')
})
test('counterexample delta and material-bound restore',async t=>{
 const root=create(t),{book,name}=await prepare(root)
 book.accept(name,book.inspect(name).token,'检查初始材料')
 const old=fs.readFileSync(path.join(root,'材料','reading.md'))
 const second=await prepare(root,2)
 assert.deepEqual(book.changes('reading').added,[{ref:'third',side:'反例'}])
 assert.match(book.plan('reading'),/优先核对 third/)
 book.accept(second.name,book.inspect(second.name).token,'纳入相反结果')
 assert.throws(()=>book.restore('reading',1,2,'模拟错误恢复'),/材料/)
 fs.writeFileSync(path.join(root,'材料','reading.md'),old)
 assert.equal(book.changes('reading').removed.length,1)
 assert.throws(()=>book.restore('reading',1,1,'模拟旧版请求'),/版本/)
 assert.equal(book.restore('reading',1,2,'已恢复原材料'),3)
 assert.match(book.report('reading'),/恢复自第1版/)
})
test('revisit binds baseline before local approval',async t=>{
 const root=create(t),{book,name}=await prepare(root)
 book.accept(name,book.inspect(name).token,'确认第一版本')
 process.env.DSH_VIEW_OWNER='123456';process.env.DSH_THINK_REVISIT='1'
 try{
  const second=await prepare(root,2)
  assert.ok(book.inspect(second.name).token)
  book.withdraw('reading',1,'撤回旧的观点')
  assert.throws(()=>book.inspect(second.name),/基线/)
 }finally{delete process.env.DSH_VIEW_OWNER;delete process.env.DSH_THINK_REVISIT}
})
