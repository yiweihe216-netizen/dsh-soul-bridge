import {localAdvisor} from './goals.mjs'
import {pathToFileURL} from 'node:url'
export async function bench(ask){
 const rows=[]
 for(let i=0;i<12;i++){
  const kind=['balance','reliability','continuity'][Math.floor(i/4)]
  const expected=i%2
  const candidates=[0,1].map(slot=>{
   const better=slot===expected
   return {slot,support:kind==='balance'&&!better?6:2,opposition:2,unverified:0,priorAttempts:4,failed:kind==='reliability'&&!better?3:0,daysIdle:kind==='continuity'&&better?10:1}
  })
  candidates.forEach(c=>{c.unverified=Math.floor(i%4/2)})
  let choice=null
  try{
   const r=await ask(candidates)
   if(r&&Object.keys(r).sort().join(',')==='reason,slot'&&[0,1].includes(r.slot)&&['balance','reliability','continuity'].includes(r.reason))choice=r
  }catch{}
  rows.push({kind,expected,chosen:choice?.slot??null,reason:choice?.reason??null,correct:choice?.slot===expected})
 }
 return {cases:rows.length,valid:rows.filter(r=>r.chosen!==null).length,correct:rows.filter(r=>r.correct).length,alwaysFirst:rows.filter(r=>r.expected===0).length,rows}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv[2]!=='--local'||!process.env.DSH_ADVISOR_MODEL)throw Error('请明确使用 --local 并设定已安装的本地 DSH_ADVISOR_MODEL')
 const result=await bench(localAdvisor)
 console.log(JSON.stringify(result,null,2))
 if(result.valid!==12)process.exitCode=1
}
