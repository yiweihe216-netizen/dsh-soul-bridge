import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import test from 'node:test'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {think} from './think.mjs'
import {writerStatus} from './writer-guard.mjs'
function init(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bridge-restart-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.mkdirSync(path.join(root,'材料'))
 fs.writeFileSync(path.join(root,'材料','study.md'),'# 练习能否提高成绩？\n支持 | a | 甲组分数提高。\n反例 | b | 乙组分数降低。')
 const out=path.join(root,'观点候选')
 const run=ask=>think(root,'demo',ask,'study.md')
 return {root,out,run}
}
const answer=async i=>i?{verdict:'pass',reason:'说明了证据限制',challenge:'两组的起点一致吗？'}:{claim:'样本表现存在差异',paragraph:'不能直接推断练习效果。',limit:'没有控制变量',test:'增加独立对照',citations:[{ref:'a',quote:'甲组分数提高'},{ref:'b',quote:'乙组分数降低'}]}
test('SIGKILL during model call releases OS lock and next worker publishes exactly once',{timeout:12000},async t=>{
 const {root,out,run}=init(t)
 const code="import {think} from './think.mjs'; await think(process.argv[1],'demo',async()=>{console.log('ready');setInterval(()=>{},1000);return new Promise(()=>{})},'study.md')"
 const child=spawn(process.execPath,['--input-type=module','-e',code,root],{cwd:import.meta.dirname,stdio:['ignore','pipe','inherit']})
 const exit=once(child,'exit')
 try{
  const ready=await Promise.race([once(child.stdout,'data'),exit])
  assert.match(String(ready[0]),/ready/)
  assert.equal(writerStatus(root).写作进程,'占用中')
  assert.match(await run(()=>assert.fail()),/持锁/)
  child.kill('SIGKILL');await exit
  assert.equal(writerStatus(root).写作进程,'当前空闲')
  assert.equal(await run(answer),'待人工审阅')
  await run(()=>assert.fail())
  assert.equal(fs.readdirSync(out).length,1)
 }finally{if(child.exitCode===null&&!child.signalCode)child.kill('SIGKILL')}
})
test('legacy marker is reported and never deleted regardless of age',async t=>{
 const {root,out,run}=init(t)
 await run(answer)
 const file=path.join(out,fs.readdirSync(out)[0])
 fs.renameSync(file,file+'.lock')
 fs.utimesSync(file+'.lock',1,1)
 assert.match(await run(()=>assert.fail()),/旧版锁/)
 assert.equal(writerStatus(root).旧版锁数量,1)
 assert.ok(fs.existsSync(file+'.lock'))
})
test('unexpected lock directory refuses work and preserves external files',async t=>{
 const {root,run}=init(t)
 fs.symlinkSync(path.join(root,'材料'),path.join(root,'.qq-writer-v15'),'dir')
 await assert.rejects(run(()=>assert.fail()),/锁目录异常/)
 assert.deepEqual(fs.readdirSync(path.join(root,'材料')),['study.md'])
})
