import {execFileSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {roleStorage} from './package/src/roles.js'
import {goalTick} from './goals.mjs'
import {growthEngine} from './growth.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
if(process.argv[2]==='--tick'){
 const root=process.argv[3]
 const db=new DatabaseSync(path.join(root,'demo.db'),{open:true})
 const roles=roleStorage(db)
 const r=roles.get('demo')
 const outcome=goalTick(root,r.soulState,'demo')
 if(outcome.task)roles.update('demo',{soulState:r.soulState},r.revision)
 console.log(JSON.stringify(outcome))
 db.close()
}else{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'goals-demo-'))
 try{
  fs.mkdirSync(path.join(root,'材料'))
  const file=path.join(root,'材料','reading.md')
  fs.writeFileSync(file,'# 文学阅读是否改善表达？\n支持 | a | 虚构样本甲阅读后表达更清晰。')
  const db=new DatabaseSync(path.join(root,'demo.db')),roles=roleStorage(db)
  const state={}
  growthEngine(state,'demo').ownerInput('开启人格成长')
  growthEngine(state,'demo',Date.now()-86400000).signal('文学',1)
  growthEngine(state,'demo').signal('文学',1)
  roles.put('demo',{soulState:state});db.close()
  const tick=()=>JSON.parse(execFileSync(process.execPath,[import.meta.filename,'--tick',root],{encoding:'utf8'}))
  const a=tick(),b=tick()
  assert.equal(a.result,'建立研究');assert.equal(b.result,'等待新材料')
  fs.appendFileSync(file,'\n反例 | b | 虚构样本乙未发现变化。')
  const c=tick()
  assert.equal(c.from,'材料不足');assert.equal(c.to,'证据冲突')
  assert.equal(fs.readdirSync(path.join(root,'持续研究')).length,2)
  for(const [i,r] of [a,b,c].entries()) console.log('独立进程',i+1,r.result,r.from??'',r.to??'',r.task??'')
  console.log('三次独立启动，两个草稿版本。仅使用临时合成数据。')
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
