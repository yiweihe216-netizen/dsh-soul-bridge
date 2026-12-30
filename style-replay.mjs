import {growthEngine} from './growth.mjs'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
export function simulate(engine){
 let s={}
 const g=i=>engine(s,'123456',Date.UTC(2026,0,1)+86400000*i)
 g(0).ownerInput('开启人格成长')
 const log=[]
 for(let i=0;i<90;i++){
  if(i<60)g(i).ownerInput(i%20<10?'少讲理论':'多讲理论')
  s=JSON.parse(JSON.stringify(s))
  log.push(g(i).view().style)
 }
 return log
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const old=await import(pathToFileURL(path.resolve(process.argv[2],'growth.mjs')))
 const before=simulate(old.growthEngine),after=simulate(growthEngine)
 const wrong=rows=>rows.slice(0,60).filter((s,i)=>i%20<10?s.startsWith('先讲'):s.startsWith('先给')).length
 const aligned=rows=>rows.slice(0,60).filter((s,i)=>i%20<10?s.startsWith('先给'):s.startsWith('先讲')).length
 console.log(JSON.stringify({before,after,wrong:[wrong(before),wrong(after)],aligned:[aligned(before),aligned(after)]},null,2))
 assert.equal(wrong(after),0)
 assert.equal(aligned(after),54)
 assert.ok(wrong(before)>=wrong(after))
}
