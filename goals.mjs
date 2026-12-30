import {beliefBook} from './beliefs.mjs'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {localStudy} from './study.mjs'
import {growthEngine} from './growth.mjs'
// BEGIN embedded
function initiativeControl(root,state,owner,line,now=Date.now()){
 const g=growthEngine(state,owner,now)
 const scope=crypto.createHash('sha256').update(JSON.stringify([String(owner),fs.realpathSync(root)])).digest('hex')
 if(!g.enabled||state.goalsV1?.scope!==scope||!state.goalsV1?.mind)return {text:'请先开启人格成长和自主研究。'}
 const book=structuredClone(state.goalsV1)
 const m=book.mind
 if(line==='开启自主提问'){
  m.inquiry??={items:[],actions:[]}
  m.inquiry.enabled=true
 }else if(!m.inquiry)return {text:'自主提问未开启。'}
 else if(line==='暂停自主提问')m.inquiry.enabled=false
 else if(line==='清空自主提问'){m.inquiry.items=[];m.inquiry.enabled=false;delete m.lookups;delete m.inquiry.readTags}
 else if(line==='查看自主目标'){
  const active=m.inquiry.enabled&&!m.paused&&!book.paused
  const topics=new Set(g.view().topics.filter(t=>['持续喜欢','近期更感兴趣'].includes(t.trend)).map(t=>t.name))
  const rows=m.inquiry.items.filter(i=>topics.has(i.topic)).slice(-5).reverse().map(i=>{
   const held=i.ids.some(id=>book.holds?.includes(id))
   return i.topic+' · '+(held?'关联专题暂停':i.phase)+'\n'+i.question+'\n'+(held?'等待恢复':i.next)
  })
  return {text:[active?'自主提问中':'自主提问暂停',...rows.length?rows:['等待持续兴趣。'],'仅按标注找线索，不判断结论。'].join('\n')}
 }else return {text:'指令不匹配。'}
 state.goalsV1=book
 return {text:'已记录 '+line+'。',changed:true}
}
function inquiryTick(root,state,owner,now=Date.now()){
 const g=growthEngine(state,owner,now)
 if(!g.enabled||!state.goalsV1?.mind?.inquiry?.enabled)return false
 const plan=researchPlan(root,state,owner,now)
 const {book,sha}=plan
 const q=book.mind?.inquiry
 if(!q?.enabled||book.paused||book.mind.paused)return false
 const day=t=>Math.floor((t+28800000)/86400000)
 const used=q.actions.filter(t=>day(t)===day(now))
 if(used.length>=2)return false
 const topics=g.view().topics.filter(t=>['持续喜欢','近期更感兴趣'].includes(t.trend)&&t.name.trim().length>=2).slice(0,12)
 const ranked=[]
 for(const {name:topic} of topics){
  const old=q.items.find(i=>i.topic===topic)
  if(old?.ids.some(id=>book.holds?.includes(id)))continue
  const sources=plan.options.filter(x=>!x.paused&&!x.stop&&x.p.title.slice(2).includes(topic))
  const rows=sources.flatMap(({p})=>p.rows.filter(r=>r.side!=='待核').map(r=>({file:p.file,ref:r.ref,side:r.side,key:sha(r.body.normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase())})))
  rows.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'))
  const stamp=sha(JSON.stringify(rows))
  if(old&&old.stamp===stamp&&old.phase!=='待检索')continue
  const yes=rows.find(r=>r.side==='支持'),no=rows.find(r=>r.side==='反例')
  const paired=!!yes&&!!no
  const priority=(old?.phase==='待检索'?20:0)+(paired?4:0)+(old?Math.min(10,day(now)-day(old.at)):8)
  ranked.push({topic,old,stamp,rows,yes,no,paired,priority})
 }
 ranked.sort((a,b)=>b.priority-a.priority||(a.old?.at||0)-(b.old?.at||0))
 if(!ranked.length)return false
 const {topic,old,stamp,rows,yes,no,paired}=ranked[0]
 const entry={topic,stamp,at:now,ids:[...new Set(rows.map(r=>sha(r.file)))],
  question:paired?'相反结果的样本、时间和指标是否可比？':yes?'哪些条件下可能不成立？':no?'在哪些条件下可能出现支持材料？':'有哪些可核实的原始材料？',
  phase:'待检索',next:'下一轮检查本地材料中的来源和相反标签。'}
 if(old){
  const refs=r=>r.file+' / '+r.ref
  if(paired){
   const alt=rows.find(r=>r.side==='反例'&&r.ref!==yes.ref&&r.key!==yes.key)
   const other=rows.find(r=>r.side==='支持'&&r.ref!==no.ref&&r.key!==no.key)
   const a=alt?yes:other||yes,b=alt||no
   entry.phase=alt||other?'待核对分歧':'来源可能重复'
   entry.next=refs(a)+' ↔ '+refs(b)+'。核查原文及引用关系。'
  }else{
   entry.phase=rows.length?'等待另一方材料':'等待材料'
   entry.next=rows.length?refs(yes||no)+'。新增相反标签后再次比较。':'当前专用材料库没有匹配记录。'
  }
 }
 q.items=[...q.items.filter(i=>i.topic!==topic&&now-i.at<45*86400000),entry].slice(-24)
 q.actions=[...used,now]
 state.goalsV1=book
 return true
}
function mindView(book,now){
 const m=book.mind
 if(!m)return null
 const recent=m.events.filter(e=>e.at<=now&&now-e.at<30*86400000)
 const events=recent.filter(e=>!e.void&&!e.excluded)
 const today=Math.floor((now+28800000)/86400000)
 const used=recent.filter(e=>Math.floor((e.at+28800000)/86400000)===today).length
 return {events,used,paused:m.paused,remaining:Math.max(0,2-used)}
}
function mindCommand(root,state,owner,line,now=Date.now()){
 if(line==='暂停自主研究'&&state.growthV2?.owner===String(owner)&&state.goalsV1?.mind){
  const scope=crypto.createHash('sha256').update(JSON.stringify([String(owner),fs.realpathSync(root)])).digest('hex')
  if(state.goalsV1.scope===scope){
   state.goalsV1=structuredClone(state.goalsV1)
   state.goalsV1.mind.paused=true
   return {changed:true,text:'已记录 暂停自主研究。'}
  }
 }
 const plan=researchPlan(root,state,owner,now)
 if(!plan)return {text:'请先开启人格成长。'}
 const {book}=plan
 if(line==='开启自主研究')book.mind??={events:[],paused:false}
 if(!book.mind)return {text:'自主研究未开启。'}
 const m=book.mind,v=mindView(book,now)
 if(line==='查看自我模型'){
  const topics=growthEngine(state,owner,now).view().topics.slice(0,3).map(t=>t.name+' '+t.trend)
  const wins=v.events.filter(e=>e.ok)
  const completed=wins.length
  const skills=['核对分歧','补充材料','寻找相反证据'].map(k=>[k,v.events.filter(e=>e.task===k)])
  const evidence=skills.map(([k,rows])=>k+'类整理 '+rows.filter(e=>e.ok).length+'/'+rows.length).join('，')
  const describe=rows=>rows.filter(e=>e.ok).length+'/'+rows.length
  const delta=[0,7].map(offset=>describe(v.events.filter(e=>{const age=(now-e.at)/86400000;return age>=offset&&age<offset+7})))
  const lines=[evidence,'角色自述 '+(topics.join('、')||'暂无持续观察'),'主人选题反馈单独计分，不作为能力证据。','本地整理近30天完成 '+completed+'/'+v.events.length+'，仅代表生成文件通过检查。','最近7天与前7天 '+delta.join(' 对比 '),'局限 '+(completed<v.events.length?'有文件冲突或写入失败，保留原稿。':'尚未验证内容质量。'),v.paused?'自主研究已暂停':'今日剩余尝试 '+v.remaining]
  for(const e of v.events.slice(-4))lines.push(new Date(e.at+28800000).toISOString().slice(0,10)+' '+e.code+' '+e.file+' '+e.reason+' '+(e.ok?'已整理':'未写入'))
  return {text:lines.join('\n')}
 }
 if(line==='查看行动理由'){
  const rows=plan.options.slice(0,5).map(x=>x.p.file.slice(0,-3)+' · '+x.motive)
  return {text:(v.paused?'已暂停':v.remaining?'剩余尝试 '+v.remaining:'今日预算用完')+'\n'+(rows.join('\n')||'等待持续兴趣或指定专题')}
 }
 if(line==='暂停自主研究')m.paused=true
 else if(line==='开启自主研究')m.paused=false
 else if(line==='撤销上次复盘'){
  const last=v.events.at(-1)
  if(!last)return {text:'没有可撤销的复盘。'}
  last.void=true
 }else if(/^纠正复盘 [a-z][a-z0-9_-]{0,39}$/.test(line)){
  const code=line.slice(5)
  const last=m.events.filter(e=>!e.void&&e.code===code&&now>=e.at&&now-e.at<30*86400000).at(-1)
  if(!last)return {text:'没有可纠正的复盘。'}
  last.excluded=!last.excluded
  state.goalsV1=book
  return {changed:true,text:last.excluded?'该次记录已排除，再次发送可恢复。':'已恢复该次记录。'}
 }else if(/^忘记复盘 [a-z][a-z0-9_-]{0,39}$/.test(line)){
  const code=line.slice(5)
  m.events=m.events.map(e=>e.code===code?{at:e.at,void:true}:e)
 }else return {text:'无效指令。'}
 state.goalsV1=book
 return {changed:true,text:'已记录 '+line+'。不改变原始笔记或当日已用次数。'}
}
function choiceSet(plan,now){
 if(!plan?.book.mind||plan.book.paused)return []
 const v=mindView(plan.book,now)
 if(v.paused||!v.remaining)return []
 const pool=plan.options.filter(x=>x.ready)
 const targeted=pool.filter(x=>x.focus)
 const conflicts=pool.filter(x=>x.p.status==='证据冲突')
 return (targeted.length?targeted:conflicts.length?conflicts:pool).slice(0,5)
}
function adviceRequest(plan,now){
 const set=choiceSet(plan,now)
 if(!set.length)return null
 const view=mindView(plan.book,now)
 const data=set.map((x,i)=>{
  const history=view.events.filter(e=>e.id===x.id)
  return {slot:i,support:x.p.yes,opposition:x.p.no,unverified:x.p.unknown,priorAttempts:history.length,failed:history.filter(e=>!e.ok).length,daysIdle:x.job?Math.max(0,Math.floor((now-x.job.at)/86400000)):null}
 })
 const stamp=plan.sha(JSON.stringify([plan.book.scope,Math.floor((now+28800000)/86400000),view.remaining,set.map(x=>[x.id,x.p.name,x.motive]),data]))
 return {data,stamp}
}
async function localAdvisor(data,model=process.env.DSH_ADVISOR_MODEL){
 if(!/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,95}$/.test(model||'')||/cloud/i.test(model))throw Error('invalid local model')
 const response=await fetch('http://127.0.0.1:11434/api/chat',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false,format:'json',options:{temperature:0,num_predict:64},messages:[
 {role:'system',content:'Select one research slot. Prefer balanced verified labels, few failures, neglected projects. Return only JSON with integer slot and reason from balance, reliability, continuity. Labels are not truth.'},
 {role:'user',content:JSON.stringify(data)}]})})
 if(!response.ok||!response.body)throw Error('model unavailable')
 const chunks=[]
 let n=0
 for await(const chunk of response.body){
  n+=chunk.length
  if(n>16384)throw Error('oversize')
  chunks.push(chunk)
 }
 const obj=JSON.parse(Buffer.concat(chunks).toString('utf8'))
 if(obj.done!==true||obj.done_reason==='length')throw Error('incomplete')
 return JSON.parse(obj.message.content)
}
async function requestAdvice(root,state,owner,ask=localAdvisor,now=Date.now()){
 const req=adviceRequest(researchPlan(root,state,owner,now),now)
 if(!req||req.data.length<2)return null
 try{
  const answer=await ask(structuredClone(req.data))
  if(!answer||Object.keys(answer).sort().join(',')!=='reason,slot'||!Number.isSafeInteger(answer.slot)||!req.data[answer.slot]||!['balance','reliability','continuity'].includes(answer.reason))return null
  return {stamp:req.stamp,slot:answer.slot,reason:answer.reason}
 }catch{return null}
}
function mindTick(root,state,now,plan,advice){
 const {book,sha,options}=plan,v=mindView(book,now)
 if(v.paused||!v.remaining)return {result:v.paused?'自主研究已暂停':'今日预算用完'}
 const choices=choiceSet(plan,now)
 const valid=advice&&choices.length>1&&advice.stamp===adviceRequest(plan,now).stamp&&Number.isSafeInteger(advice.slot)&&choices[advice.slot]&&['balance','reliability','continuity'].includes(advice.reason)
 const x=choices[valid?advice.slot:0]
 if(!x)return {result:'等待新材料'}
 const event={at:now,id:x.id,code:x.p.file.slice(0,-3),file:x.p.name,version:sha(x.p.name),reason:x.motive+(valid?(" · 模型建议"+({balance:"比较两方",reliability:"降低失败风险",continuity:"延续研究"})[advice.reason]):" · 规则选择"),task:x.task,ok:false}
 let result
 try{
  result=publishGoal(root,state,now,book,sha,x)
  event.ok=true
 }catch(e){
  result={result:e.message==='Conflicting draft'?'保留人工文件':'写入失败',failed:true}
 }
 book.mind.events=[...book.mind.events.filter(e=>now-e.at<30*86400000),event].slice(-64)
 state.goalsV1=book
 return {...result,mindChanged:true,advised:Boolean(valid)}
}
function researchPlan(root,state,owner,now=Date.now()){
 const g=growthEngine(state,owner,now)
 if(!g.enabled)return null
 const sha=s=>crypto.createHash('sha256').update(s).digest('hex')
 const scope=sha(JSON.stringify([String(owner),fs.realpathSync(root)]))
 const book=state.goalsV1?.scope===scope?structuredClone(state.goalsV1):{scope,jobs:[],history:[]}
 const interests=g.view().topics.filter(t=>['持续喜欢','近期更感兴趣'].includes(t.trend))
 const options=localStudy(root,false,plans=>plans.flatMap(p=>{
   const interest=interests.find(t=>p.title.slice(2).includes(t.name))
   const id=sha(p.file)
   const job=book.jobs.find(j=>j.id===id)
   const changed=job?.version!==sha(p.name)
   const paused=book.holds?.includes(id)
   const focus=book.focus===id
   if(!interest&&!job&&!focus&&!paused)return []
   const conflict=p.status==='证据冲突'
   const recent=book.history.slice(-3).filter(e=>e.id===id).length
   const v=mindView(book,now)
   const prev=v?.events.filter(e=>e.id===id)||[]
   const last=prev.at(-1)
   const failed=last&&!last.ok
   const failures=prev.filter(e=>!e.ok&&now-e.at<7*86400000).length
   const blocked=failed&&(last.version===sha(p.name)||now-last.at<86400000||(failures>=2&&now-last.at<3*86400000))
   const dormant=v&&!focus&&!interest
   const stop=v&&(v.paused||blocked||dormant)
   const motive=paused||v?.paused?'已暂停':blocked?(failures>=2?'重复失败，暂缓三天并等待新版本':'上次失败，等待新版本及冷却'):dormant?(job&&now-job.at>=14*86400000?'兴趣消退，放弃追踪':'兴趣不足，暂缓'):!changed?'已有相同版本':focus?'主人指定':conflict?'持续兴趣且有分歧':job?'延续既有目标':'持续兴趣'
   const priority=(v?(failed?-3:0)+(conflict?4:0)+(job&&now-job.at>=2*86400000?3:0):0)+(conflict?8:0)+(job?2:0)+(focus?5:0)+Math.min(3,interest?.days||0)-recent*3
   const task=conflict?'核对分歧':p.status==='材料不足'?'补充材料':'寻找相反证据'
   const cause=paused?'已暂停':!changed?'无新版本':job&&conflict?'新材料存在分歧':focus?'主人指定':job?'既有专题更新':'持续兴趣'
   return [{p,id,job,priority,task,cause,motive,changed,ready:changed&&!paused&&!stop,paused,focus,stop}]
 }))
 options.sort((a,b)=>Number(b.ready)-Number(a.ready)||b.priority-a.priority||a.p.file.localeCompare(b.p.file))
 return {options,book,sha}
}
function topicBoost(plan,topic){
 if(!plan)return 0
 let best=0
 for(const x of plan.options){
  if(x.paused||x.stop||!x.p.title.slice(2).includes(topic))continue
  best=Math.max(best,(x.focus?4:0)+(x.p.status==='证据冲突'?5:3))
 }
 return best
}
function researchControl(root,state,owner,line,now=Date.now()){
 const m=line.match(/^(查看研究进度|优先研究|暂停专题|恢复专题|取消优先)(?: ([a-z][a-z0-9_-]{0,39}))?$/)
 if(!m)return null
 const plan=researchPlan(root,state,owner,now)
 if(!plan)return {text:'请先开启人格成长。'}
 const {options,book,sha}=plan
 const [,op,code]=m
 if(op==='查看研究进度'){
  const rows=code?options.filter(x=>x.p.file===code+'.md'):options.slice(0,6)
  if(!rows.length)return {text:'没有匹配的活跃专题。可用“优先研究 英文代号”选定已有材料。'}
  return {text:rows.map(x=>{
   const prev=x.job?.status
   const status=prev&&prev!==x.p.status?prev+' → '+x.p.status:x.p.status
   const next=x.stop?x.motive:x.paused?'不处理':x.ready?'待整理':x.task
   const dir=path.join(root,'持续研究')
   let marked=x.job?.restoredAt&&!x.ready?' · 已重建一次':''
   if(!x.paused&&fs.existsSync(dir)&&fs.lstatSync(dir).isDirectory()){
    const dest=path.join(dir,x.p.name)
    if(fs.existsSync(dest)){
     const st=fs.lstatSync(dest)
     if(!st.isFile()||st.size>262144||fs.readFileSync(dest,'utf8')!==goalContent(x.p,x.task))marked=' · 草稿已改动'
    }else if(!x.ready)marked=' · 草稿缺失'
   }
   return [x.p.file.slice(0,-3),x.cause,status,next].join(' · ')+marked
  }).join('\n')+'\n按人工标签统计，未核实来源。'}
 }
 if(op==='取消优先'){delete book.focus}
 else{
   if(!code||!localStudy(root,false,plans=>plans.some(p=>p.file===code+'.md')))return {text:'未找到对应的材料文件。'}
   const id=sha(code+'.md')
   const holds=new Set(book.holds||[])
   if(op==='优先研究'){
    if(holds.has(id))return {text:'请先恢复该专题。'}
    book.focus=id
   }
   if(op==='暂停专题'){
    if(holds.size>=96&&!holds.has(id))return {text:'暂停清单已满。'}
    holds.add(id)
    if(book.focus===id)delete book.focus
   }
   if(op==='恢复专题')holds.delete(id)
   book.holds=[...holds]
 }
 state.goalsV1=book
 return {text:'已记录：'+line+'。仅影响本地研究调度。',changed:true}
}
function goalTick(root,state,owner,now=Date.now(),advice=null){
 const plan=researchPlan(root,state,owner,now)
 if(!plan)return {result:'未启用成长'}
 const {book,sha,options}=plan
 if(book.paused)return {result:'已暂停'}
 if(book.mind)return mindTick(root,state,now,plan,advice)
 const ready=options.filter(x=>x.ready)
 if(!ready.length)return {result:'等待新材料'}
 for(const pick of ready){
  try{return publishGoal(root,state,now,book,sha,pick)}
  catch(e){
   if(e.message!=='Conflicting draft'||pick===ready.at(-1))throw e
  }
 }
}
function goalContent(p,task){return p.body+'\n## 下次复核\n'+task+'。如果样本、时间或指标不同，分开记录。不要把来源数量当作结论。\n'}
function publishGoal(root,state,now,book,sha,pick){
 const {p,id,job}=pick
 const dir=path.join(root,'持续研究')
 if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700})
 if(!fs.lstatSync(dir).isDirectory())throw Error('Invalid study destination')
 const task=p.status==='证据冲突'?'核对分歧':p.status==='材料不足'?'补充材料':'寻找相反证据'
 const file=path.join(dir,p.name)
 // Stable content lets an interrupted write be retried after a successful publication.
 const content=goalContent(p,task)
 if(!fs.existsSync(file)){
   const tmp=path.join(dir,'.tmp-'+crypto.randomUUID())
   try{
    fs.writeFileSync(tmp,content,{flag:'wx',mode:0o600,flush:true})
    try{fs.linkSync(tmp,file)}catch(e){if(e.code!=='EEXIST')throw e}
   }finally{try{fs.unlinkSync(tmp)}catch{}}
 }
 const st=fs.lstatSync(file)
 if(!st.isFile()||st.size!==Buffer.byteLength(content)||fs.readFileSync(file,'utf8')!==content)throw Error('Conflicting draft')
 const record={id,outputHash:sha(content),version:sha(p.name),status:p.status,task,at:now}
 book.jobs=[...book.jobs.filter(j=>j.id!==id),record].slice(-96)
 book.history=[...book.history,{from:job?.status??'开始',to:p.status,task,at:now,id}].slice(-20)
 state.goalsV1=book
 return {result:job?'更新研究':'建立研究',from:job?.status,to:p.status,task}
}
function restoreMissingGoal(root,state,owner,now=Date.now()){
 const plan=researchPlan(root,state,owner,now)
 if(!plan||plan.book.paused)return false
 const dir=path.join(root,'持续研究')
 if(!fs.existsSync(dir)||!fs.lstatSync(dir).isDirectory())return false
 for(const {p,job,paused,ready,task} of plan.options){
  if(!job?.outputHash||job.restoredAt||paused||ready||job.version!==plan.sha(p.name)||plan.book.mind?.paused)continue
  const dest=path.join(dir,p.name)
  if(fs.lstatSync(dest,{throwIfNoEntry:false}))continue
  const body=goalContent(p,task)
  if(plan.sha(body)!==job.outputHash)continue
  const tmp=path.join(dir,'.repair-'+crypto.randomUUID())
  try{
   fs.writeFileSync(tmp,body,{flag:'wx',mode:0o600,flush:true})
   if(plan.sha(fs.readFileSync(tmp,'utf8'))!==job.outputHash)throw Error('修复校验失败')
   const same=localStudy(root,false,list=>list.some(q=>q.name===p.name&&q.file===p.file))
   if(!same)return false
   try{fs.linkSync(tmp,dest)}catch(e){if(e.code==='EEXIST')return false;throw e}
   job.restoredAt=now
   state.goalsV1=plan.book
   return true
  }finally{try{fs.unlinkSync(tmp)}catch{}}
 }
 return false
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
function writingFile(root,owner,preset){
 if(!/^\d{5,15}$/.test(String(owner))||typeof preset!=='string'||!preset.trim())throw Error('创作身份无效')
 const key=crypto.createHash('sha256').update(JSON.stringify([fs.realpathSync(root),String(owner),preset])).digest('hex')
 return path.join(root,'.writing-'+key+'.json')
}
function topicFeedback(state,scope,id,now){
 const rows=(state.growthV2?.writingVotes||[]).filter(e=>e.scope===scope&&e.id===id&&[1,-1].includes(e.sign)&&e.at<=now&&now-e.at<30*86400000)
 const raw=rows.reduce((s,e)=>s+e.sign*(now-e.at<7*86400000?2:1),0)
 return {rows,adjust:Math.max(-3,Math.min(3,raw))}
}
function writingVote(root,state,owner,preset,line,now=Date.now()){
 const m=/^(选题有用|选题重复|撤销选题反馈|查看选题反馈) ([a-z][a-z0-9_-]{0,39})$/.exec(line)
 if(!m)return {text:'请使用命令加空格和专题代号。'}
 const plan=researchPlan(root,state,owner,now)
 if(!plan)return {text:'请先开启人格成长。'}
 const [_,op,code]=m,id=plan.sha(code+'.md')
 const scope=plan.sha(JSON.stringify([plan.book.scope,preset]))
 const prior=topicFeedback(state,scope,id,now)
 const summary=()=>{const v=topicFeedback(state,scope,id,now);return code+' · 近30天有效反馈 '+v.rows.length+' 条 · 排序调整 '+(v.adjust>0?'+':'')+v.adjust}
 if(op==='查看选题反馈')return {text:summary()}
 const all=(state.growthV2.writingVotes||[]).filter(e=>now-e.at<30*86400000)
 if(op==='撤销选题反馈'){
  const last=prior.rows.at(-1)
  if(!last)return {text:'没有可撤销的反馈。'}
  state.growthV2.writingVotes=all.filter(e=>e!==last)
 }else{
  const x=plan.options.find(x=>x.id===id)
  if(!x||!writingList(root,state,owner,now,preset).some(j=>j.name===x.p.name))return {text:'该专题不在当前创作清单。'}
  const version=plan.sha(x.p.name)
  if(prior.rows.some(e=>e.version===version))return {text:'该版已评价，修改前请撤销选题反馈。'}
  if(prior.rows.some(e=>Math.floor((e.at+28800000)/86400000)===Math.floor((now+28800000)/86400000)))return {text:'同一专题每天只计一次。'}
  if(all.length>=256)return {text:'反馈记录已满。'}
  state.growthV2.writingVotes=[...all,{scope,id,version,at:now,sign:op==='选题有用'?1:-1}]
 }
 return {changed:true,text:'已更新 '+summary()}
}
function writingList(root,state,owner,now=Date.now(),preset='qq-girlfriend'){
 if(state.goalsV1?.mind?.paused)return []
 const plan=researchPlan(root,state,owner,now)
 if(!plan||plan.book.paused)return []
 const interests=growthEngine(state,owner,now).view().topics.filter(t=>['持续喜欢','近期更感兴趣'].includes(t.trend))
 const jobs=[]
 for(const x of plan.options){
  const p=x.p
  if(x.paused||x.changed||x.stop||!p.yes||p.yes+p.no<2)continue
  const interest=interests.find(t=>p.title.slice(2).includes(t.name))
  if(!interest&&!x.focus)continue
  const rows=p.rows.filter(r=>r.side!=='待核')
  if(rows.length>24||JSON.stringify(rows).length>9000)continue
  const origin=x.focus?'主人指定':'持续兴趣'
  const scope=plan.sha(JSON.stringify([plan.book.scope,preset]))
  const {adjust}=topicFeedback(state,scope,x.id,now)
  let traceBonus=0
  if(process.env.DSH_QQ_TRACE==='1'&&process.env.DSH_QQ_VIEWS_DIR===root&&rows.some(r=>r.ref.startsWith('src_'))){
   try{traceBonus=beliefBook(root,owner,preset).trace(p.file.slice(0,-3),process.env.DSH_QQ_CLIPS_DIR,p).bonus}catch{}
  }
  const score=traceBonus+(plan.book.mind&&x.task==='核对分歧'?2:0)+adjust+(p.no?8:0)+(x.focus?5:0)+Math.min(4,interest?.days||0)
  jobs.push({name:p.name,origin,adjust,traceBonus,score,form:p.no?'分歧对照':'条件分析'})
 }
 return jobs.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name))
}
function syncWriting(root,state,owner,preset,now=Date.now()){
 const file=writingFile(root,owner,preset)
 const tmp=file+'.'+crypto.randomUUID()
 try{
  const jobs=writingList(root,state,owner,now,preset)
  fs.writeFileSync(tmp,JSON.stringify({at:now,jobs}),{flag:'wx',mode:0o600,flush:true})
  fs.renameSync(tmp,file)
  return jobs
 }finally{try{fs.unlinkSync(tmp)}catch{}}
}
function writingQueue(root,owner,preset,now=Date.now()){
 const file=writingFile(root,owner,preset)
 if(!fs.existsSync(file))return []
 const st=fs.lstatSync(file)
 if(!st.isFile()||st.size>32768||st.nlink!==1)throw Error('创作清单异常')
 const {at,jobs}=JSON.parse(fs.readFileSync(file,'utf8'))
 if(!Number.isSafeInteger(at)||at>now||now-at>1200000||!Array.isArray(jobs))return []
 return jobs.filter(j=>['分歧对照','条件分析'].includes(j.form)&&['持续兴趣','主人指定'].includes(j.origin))
}
// END embedded
export {initiativeControl,inquiryTick,requestAdvice,localAdvisor,mindCommand,restoreMissingGoal,writingVote,writingList,syncWriting,writingQueue,goalTick,goalSummary,researchControl,researchPlan,topicBoost}
