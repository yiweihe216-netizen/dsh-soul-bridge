import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {localStudy} from './study.mjs'
import {growthEngine} from './growth.mjs'
// BEGIN embedded
function goalTick(root,state,owner,now=Date.now()){
 const g=growthEngine(state,owner,now)
 if(!g.enabled)return {result:'未启用成长'}
 const sha=s=>crypto.createHash('sha256').update(s).digest('hex')
 const scope=sha(JSON.stringify([String(owner),fs.realpathSync(root)]))
 const book=state.goalsV1?.scope===scope?structuredClone(state.goalsV1):{scope,jobs:[],history:[]}
 if(book.paused)return {result:'已暂停'}
 const interests=g.view().topics.filter(t=>['持续喜欢','近期更感兴趣'].includes(t.trend))
 const pick=localStudy(root,false,plans=>{
   const options=plans.map(p=>{
    const interest=interests.find(t=>p.title.slice(2).includes(t.name))
    const id=sha(p.file)
    const job=book.jobs.find(j=>j.id===id)
    if(!interest||job?.version===sha(p.name))return null
    const priority=(p.status==='证据冲突'?4:0)+(job?2:0)+Math.min(3,interest.days)
    return {p,id,priority,job}
   }).filter(Boolean)
   return options.sort((a,b)=>b.priority-a.priority)[0]
 })
 if(!pick)return {result:'等待新材料'}
 const {p,id,job}=pick
 const dir=path.join(root,'持续研究')
 if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700})
 if(!fs.lstatSync(dir).isDirectory())throw Error('Invalid study destination')
 const task=p.status==='证据冲突'?'核对分歧':p.status==='材料不足'?'补充材料':'寻找相反证据'
 const file=path.join(dir,p.name)
 // Stable content lets an interrupted write be retried after a successful publication.
 const content=p.body+'\n## 下次复核\n'+task+'。如果样本、时间或指标不同，分开记录。不要把来源数量当作结论。\n'
 if(!fs.existsSync(file)){
   const tmp=path.join(dir,'.tmp-'+crypto.randomUUID())
   try{
    fs.writeFileSync(tmp,content,{flag:'wx',mode:0o600,flush:true})
    try{fs.linkSync(tmp,file)}catch(e){if(e.code!=='EEXIST')throw e}
   }finally{try{fs.unlinkSync(tmp)}catch{}}
 }
 const st=fs.lstatSync(file)
 if(!st.isFile()||st.size!==Buffer.byteLength(content)||fs.readFileSync(file,'utf8')!==content)throw Error('Conflicting draft')
 const record={id,version:sha(p.name),status:p.status,task,at:now}
 book.jobs=[...book.jobs.filter(j=>j.id!==id),record].slice(-96)
 book.history=[...book.history,{from:job?.status??'开始',to:p.status,task,at:now,id}].slice(-20)
 state.goalsV1=book
 return {result:job?'更新研究':'建立研究',from:job?.status,to:p.status,task}
}
function goalSummary(state,owner,root){
 if(!root||!growthEngine(state,owner).enabled)return ''
 try{
 const scope=crypto.createHash('sha256').update(JSON.stringify([String(owner),fs.realpathSync(root)])).digest('hex')
 const book=state.goalsV1
 if(!book||book.scope!==scope)return ''
 const allowed=['开始','证据冲突','材料不足','仅有支持','仅有反例','核对分歧','补充材料','寻找相反证据']
 const events=book.history.slice(-3).map(e=>[String(e.id).slice(0,6).replace(/[^a-f0-9]/g,''),...[e.from,e.to,e.task].filter(x=>allowed.includes(x))])
 return '本地目标历史（不同专题分别记录），只按人工标注整理，未核实。'+JSON.stringify(events)
 }catch{return ''}
}
// END embedded
export {goalTick,goalSummary}
