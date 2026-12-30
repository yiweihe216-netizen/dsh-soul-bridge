import {localStudy} from './study.mjs'
// BEGIN embedded
function startRoutine({root,parallel,local,proactive,clock=setInterval,stop=clearInterval}){
 const timers=[]
 let busy=false,closed=false
 if(root){
  local()
  timers.push(clock(local,900000))
 }
 if(!root||parallel){
  timers.push(clock(async()=>{
   if(busy||closed)return
   busy=true
   try{await proactive()}finally{busy=false}
  },60000))
 }
 return ()=>{closed=true;for(const token of timers)stop(token)}
}
function recallNotes(root,query){
 const needle=query.trim().toLowerCase()
 if(needle.length<2||needle.length>32||!/^([\p{L}\p{N} _-])+$/u.test(needle))return '关键词限2到32字。'
 const hits=localStudy(root,false,plans=>plans.flatMap(p=>{
  const title=p.title.slice(2)
  return p.rows.flatMap(r=>{
   if(r.side==='待核')return []
   const i=r.body.toLowerCase().indexOf(needle)
   const inTitle=title.toLowerCase().includes(needle)
   if(!inTitle&&i<0)return []
   return [{rank:Number(inTitle)*2+Number(i>=0),source:p.file+' / '+r.ref,side:r.side,
     text:r.body.slice(Math.max(0,i-25),Math.max(0,i-25)+110)}]
  })
 }))
 const seen=new Set()
 const results=hits.sort((a,b)=>b.rank-a.rank).filter(x=>{
  const key=x.source.split(' / ')[0]+' '+x.side+' '+x.text
  if(seen.has(key))return false
  seen.add(key);return true
 })
 // Preserve the strongest hit, then give its own topic a contrasting source.
 const first=results[0]
 if(first){
  const topic=first.source.split(' / ')[0]
  const other=results.findIndex(x=>x.side!==first.side&&x.source.startsWith(topic+' / '))
  if(other>=3)results.splice(2,0,...results.splice(other,1))
 }
 results.splice(3)
 return results.length?'本地摘要，标签由录入者提供，未经事实核查。\n'+results.map(x=>x.source+' · '+x.side+'\n'+x.text).join('\n'):'未找到可用材料。'
}
// END embedded
export {startRoutine,recallNotes}
