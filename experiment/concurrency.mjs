import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
const base=path.resolve(process.argv[2])
const {prepare}=await import(pathToFileURL(path.join(base,'belief-fixture.mjs')))
for(let i=0;i<4;i++){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'concurrency-'))
 try{
  const {book,name}=await prepare(root)
  book.accept(name,book.inspect(name).token,'核对合成记录')
  const worker=k=>new Promise((resolve,reject)=>{
   const p=spawn(process.execPath,['beliefs.mjs',root,'withdraw','reading','1','合成撤回编号'+k],{cwd:base,env:{DSH_VIEW_OWNER:'123456',DSH_VIEW_PRESET:'qq-girlfriend'},stdio:'ignore'})
   p.once('error',reject);p.once('close',resolve)
  })
  const codes=await Promise.all([0,1,2].map(worker)),events=book.read('reading')
  console.log(JSON.stringify({round:i,codes,count:events.length,action:events.at(-1).action}))
  assert.deepEqual([...codes].sort(),[0,1,1])
  assert.equal(events.length,2)
  assert.equal(events[1].action,'撤回')
  assert.equal(events[1].reason,'合成撤回编号'+codes.indexOf(0))
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
