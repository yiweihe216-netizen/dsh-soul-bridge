import {growthEngine} from './growth.mjs'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const old=await import(pathToFileURL(path.resolve(process.argv[2],'growth.mjs')))
for(const gap of [1,3,7]){
 for(const n of [2,4,8]){
  const results=[]
  for(const engine of [old.growthEngine,growthEngine]){
   let s={},wrong=0,aligned=0
   for(let i=0;i<90;i++){
    const get=()=>engine(s,'123456',i*gap*86400000)
    if(!i)get().ownerInput('开启人格成长')
    if(i%n===0)get().ownerInput('少讲理论')
    get().ownerInput('多讲理论')
    s=JSON.parse(JSON.stringify(s))
    const style=get().view().style
    wrong+=Number(style.startsWith('先给'))
    aligned+=Number(style.startsWith('先讲'))
   }
   results.push({wrong,aligned})
  }
  console.log(JSON.stringify({gap,n,results}))
  assert.equal(results[1].aligned,89)
  assert.equal(results[1].wrong,0)
 }
}
