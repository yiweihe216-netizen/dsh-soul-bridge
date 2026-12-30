import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
const load=name=>import(pathToFileURL(path.resolve(process.argv[2],name+'.mjs')))
const {prepare}=await load('belief-fixture'),{beliefBook}=await load('beliefs')
for(const phase of [1,2]){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'controls-'))
 try{
  const {book,name}=await prepare(root,phase)
  book.accept(name,book.inspect(name).token,'检查材料方向')
  const result=book.report('reading')
  const label=result.split('人工确认')[0]
  const warning=/正反|分歧|矛盾/.test(label)
  const other=beliefBook(root,'123456','another')
  const {book:b,name:n}=await prepare(root,phase===1?2:1,'654321')
  b.accept(n,b.inspect(n).token,'独立主体核对')
  assert.equal(other.read('reading').length,0)
  assert.equal(book.read('reading').length,1)
  assert.notEqual(book.read('reading')[0].claim,b.read('reading')[0].claim)
  assert.doesNotMatch(book.report('reading'),/两个样本|不能假定/)
  const output={phase,warning,expected:phase===2,changedMaterialHidden:true}
  console.log(JSON.stringify(output))
  if(process.argv[3]==='strict')assert.equal(warning,phase===2)
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
