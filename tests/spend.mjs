import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {Worker} from 'node:worker_threads'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import fs from 'node:fs'
import {ledger,compare} from '../src/spend.js'
const s={header:{cwd:'/a'}}
function setup(t){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 let time=Date.parse('2026-12-31T15:59Z')
 const handle=ledger(db,()=>time)
 return {cmd:x=>handle(s,x),handle,next:()=>time+=60000}
}
test('三平台核算与非法输入',()=>{
 assert.deepEqual(compare('mt/18/2.31/1/2 tb/19/1/0/2 jd/19/0/0/0').map(r=>r.total),['18.00','19.00','19.31'])
 for(const bad of ['tb/20/0/0/21','mt/1.005/1/1/1','tb/2/0/0/0 tb/2/1/1/0','jd/2/0/0/-1','https://example.com'])assert.throws(()=>compare(bad))
})
test('默认零额度，跨目录共享，拒绝子会话',t=>{
 const {handle,cmd}=setup(t)
 assert.throws(()=>cmd('hold book jd 1'))
 cmd('limit 10')
 assert.throws(()=>handle({header:{cwd:'/',origin:'subagent'}},'limit 20'))
 cmd('hold book jd 9.99')
 assert.throws(()=>handle({header:{cwd:'/b'}},'hold pen tb 0.02'))
 assert.equal(cmd('status').可用,'0.01')
})
test('同一代号重试及改变金额',t=>{
 const {cmd}=setup(t)
 cmd('limit 20')
 const id=cmd('hold lunch mt 20').记录.编号
 assert.equal(cmd('hold lunch mt 20').已有记录.编号,id)
 assert.throws(()=>cmd('hold lunch mt 19'))
 assert.equal(cmd('cancel '+id).可用,'20.00')
 assert.throws(()=>cmd('paid '+id+' 20'))
 assert.equal(cmd('list').记录.length,1)
})
test('跨月保留未知状态，超支如实记录，禁止重复记账',t=>{
 const {cmd,next}=setup(t)
 cmd('limit 30')
 const id=cmd('hold lunch mt 20').记录.编号
 next()
 assert.equal(cmd('status').可用,'-20.00')
 cmd('limit 20')
 for(let j=0;j<2;j++)assert.equal(cmd('paid '+id+' 21').可用,'-1.00')
 assert.throws(()=>cmd('paid '+id+' 20'))
 assert.throws(()=>cmd('cancel '+id))
 assert.throws(()=>cmd('hold pen tb 1'))
})
test('12 个独立 SQLite 连接争用同一预算',async t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'ledger-')),file=join(dir,'db')
 const db=new DatabaseSync(file,{timeout:5000}),cmd=ledger(db)
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true})})
 cmd(s,'limit 30')
 const src=`import {ledger} from '${new URL('../src/spend.js',import.meta.url).href}'
 import {DatabaseSync} from 'node:sqlite'
 import {workerData as d,parentPort} from 'node:worker_threads'
 const db=new DatabaseSync(d.file,{timeout:5000})
 try{ledger(db)(d.s,'hold item'+d.i+' tb 10');parentPort.postMessage(1)}
 catch(e){if(!e.message.includes('余额不足'))throw e;parentPort.postMessage(0)}
 finally{db.close()}`
 const values=await Promise.all(Array.from({length:12},async(_,i)=>{
  const w=new Worker(new URL('data:text/javascript,'+encodeURIComponent(src)),{workerData:{file,i,s}})
  const [[n]]=await Promise.all([once(w,'message'),once(w,'exit')])
  return n
 }))
 assert.equal(values.reduce((a,b)=>a+b),3)
 assert.equal(cmd(s,'status').可用,'0.00')
})
