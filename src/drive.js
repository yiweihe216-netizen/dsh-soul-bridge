import {summary} from './inquiry.js'
import {hash} from './util.js'

const clamp=n=>Math.max(0,Math.min(100,n))
const recent=(v,topic)=>(v.journal||[]).slice(-5).filter(r=>r.topic===topic).length

// Planning never fetches pages or calls a model. Goals only bias existing topics.
export function plan(v,p,lib,now=Date.now()){
  const options=[]
  const add=(action,score,topic,reason,signals,extra={})=>options.push({action,score,topic,reason,signals,...extra})
  const local=v.sources.includes('local')
  const remote=v.sources.filter(x=>x!=='local'&&!(v.activity?.cooldown?.[x]?.until>now))
  const seen=new Set(v.seen)
  const journal=v.journal||[]
  const unread=(v.inbox||[]).length
  const drive=v.activity||{}
  const style=/文学|写作|创作|随笔/.test(p.core)
  const base={好奇心:0,新鲜感:0,兴趣满足度:0,目标关联:0,创作意愿:0,交流意愿:0}
  const notes=local?lib:null
  if(notes)notes.refresh()
  for(const t of v.topics){
    const name=t.name
    const goal=p.goals.some(g=>g.body.includes(name))
    const n=recent(v,name)
    const age=Math.max(0,v.cycles-(t.lastSelected||0))
    const inquiry=v.inquiries?.find(i=>i.topic===name)
    const view=local&&inquiry?summary(inquiry,lib):null
    const conflict=view?.status==='证据冲突'
    const key=view&&hash(JSON.stringify(view))
    const fresh=local&&lib.find(name,true,seen,true).length>0
    const entries=local?journal.filter(e=>e.topic===name&&e.material&&lib.available(e.material.file)&&lib.digest(e.material.file)===e.material.digest):[]
    const last=entries.at(-1)
    const material=last?.ref!==drive.written?.[hash(name)]?last:null
    const gift=local?journal.findLast(e=>e.topic===name&&e.output&&e.auto&&lib.available(e.output)&&lib.digest(e.output)===e.outputDigest):null
    const signals={
      好奇心:clamp((conflict?80:view?48:24)+t.weight*3+age*3),
      新鲜感:fresh?100:clamp(15+age*8),
      兴趣满足度:clamp(n*25),
      目标关联:goal?100:0,
      创作意愿:material?clamp(42+entries.length*12+(style?16:0)+(goal?14:0)):0,
      交流意愿:gift&&gift.output!==drive.offered?.[hash(name)]&&!unread?clamp(73+(goal?14:0)+(/交流|分享/.test(p.core)?10:0)):0
    }
    const interest=signals.好奇心*.24+signals.新鲜感*.26+signals.目标关联*.18-signals.兴趣满足度*.2
    if(conflict&&drive.reviewed?.[hash(name)]!==key)
      add('思考',120,name,'支持与反例并存，先梳理分歧',signals,{view,key})
    if(fresh)add('阅读',Math.round(34+interest+(conflict?18:0)),name,goal?'有与进行中目标相关的未读笔记':'发现未读笔记',signals,{source:'local'})
    if(remote.length&&t.approved){
      const source=remote[(drive.remote||0)%remote.length]
      add('阅读',Math.round(23+interest+Math.min(28,(drive.sinceRemote||0)*6)),name,'轮到已授权的公开来源，是否有新内容尚未知',signals,{source})
    }
    if(material&&local)add('创作',signals.创作意愿,name,style?'已有素材且人格偏好写作':'已积累可复核的本地素材',signals,{material,view})
    if(signals.交流意愿&&local)add('交流',signals.交流意愿,name,'有尚未提示的本地作品',signals,{gift})
  }
  if(local&&(drive.pending||0)>=4)add('整理',95,'','有四条以上新选材尚未整理',base)
  add('暂停',0,'',v.sources.some(x=>drive.cooldown?.[x]?.until>now)?'公开来源冷却中，暂无其他行动':'当前没有值得执行的候选行动',base)
  options.sort((a,b)=>b.score-a.score)
  return options[0]
}
export function finish(v,d,now){
  const step=v.steps.at(-1)
  step.result=v.last
  if(d.action!=='阅读'||d.source==='local')return
  const map=v.activity.cooldown??={}
  const prev=map[d.source]
  if(v.last.startsWith('见闻-')){delete map[d.source];return}
  const misses=(prev?.misses||0)+1
  const wait=misses>=2?Math.min(8,2**(misses-1)):0
  map[d.source]={misses,until:now+wait*v.minutes*60000}
  if(wait)step.cooldownMinutes=wait*v.minutes
}
export function brief(d){
  const {action,topic,reason,signals,score,source}=d
  return {action,topic,reason,signals,score,source}
}
export function trace(v,d,now){
  v.steps=[...(v.steps||[]),{at:new Date(now).toISOString(),...brief(d)}].slice(-24)
}
export async function perform(d,v,p,lib,model,now,fresh,clean){
  const a=v.activity??={}
  const key=hash(d.topic),date=new Date(now).toISOString()
  const view=d.view
  if(d.action==='思考'){
    const paths=view.notes.map(x=>x.side+' · '+x.file)
    v.last=lib.write('思考',[date,view.claim,'材料存在冲突，暂缓结论。',...paths,view.question,view.next||''].join('\n\n'))
    ;(a.reviewed??={})[key]=d.key
  }else if(d.action==='交流'){
    const item={topic:d.topic,file:d.gift.output,at:date,digest:d.gift.outputDigest}
    v.inbox=[item]
    ;(a.offered??={})[key]=item.file
    v.last='已放入本地收件箱，未对外发送'
  }else if(d.action==='整理'){
    const rows=v.journal.slice(-12).map(e=>[e.date,e.topic,e.ref,e.output].filter(Boolean).join(' · '))
    const report=lib.weave(v.topics,true)
    v.last=lib.write('维护',[date,'本地主题索引 · '+report.file,'最近的学习记录',...rows].join('\n\n'))
    a.pending=0
  }else if(d.action==='创作'){
    const entry=d.material,m=entry.material
    const body=lib.excerpt(m)
    if(!body)throw Error('原资料已改变')
    const {claim,status,question}=view||{}
    const answer=await model({action:'创作',source:'local',topic:d.topic,choices:[body],persona:p.core.slice(0,350),style:v.voice,investigation:{claim,status,question}})
    const dest=fresh()
    if(!dest.available(m.file)||dest.digest(m.file)!==m.digest)throw Error('原资料已改变')
    const draft=answer===null?'「'+d.topic+'」写作提纲\n\n从材料出发：'+body+'\n\n比较不同情境，寻找反例。\n\n'+(question||'哪些观察能检验这一解释？'):answer.pick===0?answer.draft:null
    if(!clean(draft)||draft.length>6000||draft.trim()===body.trim()||v.journal.some(e=>e.fingerprint===hash(draft.trim()))){
      v.last='没有可保留的新作品'
    }else{
      const caution=status==='证据冲突'?'材料存在冲突，暂缓结论。'+question+'\n\n':''
      const output=dest.write('创作',caution+draft+'\n\n本地草稿 · 未核验 · '+entry.ref)
      v.journal=[...v.journal,{date,topic:d.topic,source:'local',ref:entry.ref,verdict:answer?'草稿':'提纲',output,outputDigest:dest.digest(output),fingerprint:hash(draft.trim()),auto:true}].slice(-32)
      v.last=v.draft=output
    }
    ;(a.written??={})[key]=entry.ref
  }
}
