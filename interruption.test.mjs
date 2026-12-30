import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {prepare} from './belief-fixture.mjs'
import {replay} from './contract.mjs'
const script=`
import fs from 'node:fs'
import path from 'node:path'
import {beliefBook} from './beliefs.mjs'
const [root,phase]=process.argv.slice(1)
const write=fs.writeFileSync,link=fs.linkSync
function hit(f){
 return path.basename(f)==='reading.000002.json'&&path.basename(path.dirname(f)).startsWith(phase.endsWith('primary')?'.qq-views-':'.qq-audit-')
}
fs.writeFileSync=(f,data,opts)=>{
 if(!hit(f))return write(f,data,opts)
 write(f,phase.startsWith('partial')?data.slice(0,10):data,opts)
 process.exit(77)
}
fs.linkSync=(a,b)=>{
 link(a,b)
 if(hit(b))process.exit(77)
}
beliefBook(root,'123456').withdraw('reading',1,'中断测试撤回')
`
for(const phase of ['receipt','primary','partial','partial-primary'])test('restart after withdrawal interrupted at '+phase,async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'interrupted-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const {book,name}=await prepare(root)
 book.accept(name,book.inspect(name).token,'核对合成材料')
 const child=spawnSync(process.execPath,['--input-type=module','-e',script,root,phase],{cwd:import.meta.dirname})
 assert.equal(child.status,77,child.stderr.toString())
 const query=async()=>(await replay(root))[0].body
 assert.doesNotMatch(await query(),/两个样本/)
 if(phase.startsWith('partial')){
  assert.throws(()=>book.recoverWithdrawal('reading'))
  assert.match(await query(),/暂不可读/)
  return
 }
 if(phase==='receipt')assert.equal(book.recoverWithdrawal('reading'),2)
 assert.match(await query(),/已撤回/)
 assert.equal(book.read('reading').length,2)
})
test('two independent processes cannot overwrite the same withdrawal revision',async t=>{
 const {spawn}=await import('node:child_process')
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'two-writers-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const {book,name}=await prepare(root)
 book.accept(name,book.inspect(name).token,'核对合成记录')
 const worker=reason=>new Promise((resolve,reject)=>{
  const proc=spawn(process.execPath,['beliefs.mjs',root,'withdraw','reading','1',reason],{cwd:import.meta.dirname,env:{...process.env,DSH_VIEW_OWNER:'123456',DSH_VIEW_PRESET:'qq-girlfriend'},stdio:'ignore'})
  proc.once('error',reject)
  proc.once('close',resolve)
 })
 assert.deepEqual((await Promise.all([worker('甲方撤回记录'),worker('乙方撤回记录')])).sort(),[0,1])
 const events=book.read('reading')
 assert.equal(events.length,2)
 assert.equal(events[1].action,'撤回')
 assert.match(events[1].reason,/^[甲乙]方撤回记录$/)
})
