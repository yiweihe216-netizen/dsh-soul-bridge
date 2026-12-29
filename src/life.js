import {hash} from './util.js'
import {summary} from './inquiry.js'

function snapshot(v){
  return {voice:v.voice||'未设置',weights:Object.fromEntries(v.topics.map(t=>[t.name,t.weight]))}
}
function changes(a,b){
  const diff=[]
  if(a.voice!==b.voice)diff.push('表达倾向 '+a.voice+' → '+b.voice)
  for(const k of new Set([...Object.keys(a.weights),...Object.keys(b.weights)])){
    const val=x=>Object.hasOwn(x.weights,k)?x.weights[k]:'无'
    if(val(a)!==val(b))diff.push(k+' '+val(a)+' → '+val(b))
  }
  return diff
}
function verified(e,l){
  return e.links.every(r=>r.digest&&l.digest(r.file)===r.digest)
}
function describe(e,l){
  const {links,...meta}=e
  return {...meta,files:links.map(r=>r.file),current:verified(e,l)}
}
export function timeline(v,l,topic=''){
  return (v.life?.events||[]).filter(e=>!topic||e.topic===topic||e.diff.some(d=>d.startsWith(topic+' '))).slice(-12).map(e=>describe(e,l))
}
function effective(v,l){
  const events=v.life.events
  const undone=new Set(events.map(e=>e.reverts).filter(Boolean))
  const reset=events.findLastIndex(e=>e.kind==='重新设定')
  return events.slice(reset+1).filter(e=>e.id>(v.life.cut||0)&&!undone.has(e.id)&&verified(e,l)&&e.links.every(r=>l.available(r.file)))
}
export function suggest(v,l,p){
  const recent=effective(v,l)
  const proposals=[]
  for(const {name} of v.topics){
    const records=recent.filter(e=>e.topic===name&&e.kind==='学习')
    if(!records.length)continue
    const evidence=v.inquiries?.find(e=>e.topic===name)
    const conflict=evidence&&summary(evidence,l).status==='证据冲突'
    const draft=recent.some(e=>e.topic===name&&e.output)
    const body=conflict?'比较「'+name+'」的相反材料，列出样本差异与需要补查的条件':
      draft?'复核「'+name+'」草稿中的关键说法并补上来源':
      '为「'+name+'」寻找一条反例，再写一份比较提纲'
    const refs=records.slice(-3).map(e=>e.id)
    const id=hash(JSON.stringify([body,refs])).slice(0,10)
    if(!v.life.closed.includes(id)&&!p.goals.some(g=>g.body===body))
      proposals.push({id,body,refs,priority:conflict?3:draft?2:1})
  }
  return proposals.sort((a,b)=>b.priority-a.priority).slice(0,3)
}
export function reviewLife(v,l,p,now){
  const events=v.life.events.slice(-24)
  const ranked=events.filter(e=>verified(e,l)).sort((a,b)=>b.importance-a.importance||b.id-a.id).slice(0,6).sort((a,b)=>a.id-b.id)
  const stale=events.length-events.filter(e=>verified(e,l)).length
  const lines=ranked.map(e=>[
    '### #'+e.id+' · '+e.kind+' · '+e.date,
    [e.topic,e.feedback].filter(Boolean).join(' '),e.diff.join('，')||'无兴趣权重或表达变化',
    e.reverts?'撤回事件 #'+e.reverts:'',
    e.links.map(x=>x.file).join(' · ')
  ].filter(Boolean).join('\n\n'))
  const shared=events.filter(e=>e.kind==='用户标记'&&verified(e,l)&&e.links.every(r=>l.available(r.file))).map(e=>e.links[0].file)
  const goals=suggest(v,l,p)
  const live=effective(v,l).filter(e=>e.id>v.life.seq-24)
  const learned=live.filter(e=>e.kind==='学习')
  const outputs=live.filter(e=>e.output)
  const latest=live.findLast(e=>e.kind==='反馈')
  const account=[
    learned.length?'我在可核对的记录中选取过 '+learned.length+' 次材料，涉及'+[...new Set(learned.map(e=>'「'+e.topic+'」'))].join('、')+'。':'本期没有可核对且仍生效的选材记录。',
    outputs.length?'我保留了 '+outputs.length+' 份提纲或草稿，尚未核验作品质量。':'',
    latest?'最近一次有效反馈是对「'+latest.topic+'」的 '+latest.feedback+' 评价（#'+latest.id+'）。':'',
    goals.length?'我建议下一步'+goals[0].body+'。这项建议尚未采纳。':''
  ].filter(Boolean).join('')
  const text=['记录时间 '+new Date(now).toISOString(),'## 本期自述',account,'## 当前状态',
    '表达倾向 '+(v.voice||'未设置')+'。兴趣权重 '+(v.topics.map(t=>t.name+' '+t.weight).join('、')||'未设置'),
    '## 近期轨迹','最近 '+events.length+' 条中有 '+stale+' 条关联文件失效。按事件类型和变更数量筛选，以下为历史快照。',...lines,
    '## 用户明确标记的共同经历',shared.join('、')||'本期无可核对的用户标记。',
    '## 候选目标（尚未采纳）',goals.map(g=>g.body+'（依据 #'+g.refs.join('、#')+'）').join('\n\n')||'暂无。']
  const file=l.write('自传',text.join('\n\n'))
  v.life.last={file,at:now,through:v.life.seq}
  v.life.pending=0
  delete v.life.warning
  return {file,shared:shared.length,stale,goals}
}
export function record(v,l,p,event,now=Date.now()){
  const life=v.life
  if(!life?.enabled)return
  const last=life.frame
  const frame=snapshot(v)
  const diff=changes(last,frame)
  const {files=[],...meta}=event
  const links=files.filter(Boolean).map(file=>({file,digest:l.digest(file)}))
  const base={'用户标记':8,'反馈':6,'撤回':7,'学习':3,'创作':5,'重新设定':4}[event.kind]||2
  const e={...meta,id:++life.seq,date:new Date(now).toISOString(),diff,importance:Math.min(10,base+diff.length),links}
  life.events=[...life.events,e].slice(-96)
  life.frame=frame
  life.pending++
  if(life.pending>=life.every){
    try{reviewLife(v,l,p,now);delete life.warning}
    catch{life.warning='复盘写入失败，请检查仓库或手动执行 /mind reflect'}
  }
  return e.id
}
export function recordCycle(v,old,l,p,now){
  if(!v.life?.enabled)return
  const latest=v.journal?.at(-1)
  if(!latest||JSON.stringify(latest)===JSON.stringify(old.journal?.at(-1)))return
  const h=v.history.at(-1)
  const learned=h&&h.note!==old.history.at(-1)?.note
  const id=record(v,l,p,{kind:learned?'学习':'创作',topic:latest.topic,output:!!latest.output,
    files:[latest.ref,learned?h.note:null,latest.output,latest.origin||latest.material?.file]},now)
  if(learned)h.lifeId=id
}
export function lifeCommand(v,l,p,op,arg,clean){
  if(op==='life'){
    if(!['on','off'].includes(arg))throw Error('life on 或 off')
    const life=v.life??={seq:0,events:[],closed:[],pending:0,every:5}
    if(!life.enabled&&arg==='on'){
      if(life.frame&&changes(life.frame,snapshot(v)).length)life.cut=life.seq
      life.frame=snapshot(v)
    }
    life.enabled=arg==='on'
    return {enabled:life.enabled,every:life.every,last:life.last}
  }
  if(!v.life?.enabled)throw Error('请先执行 /mind life on')
  if(op==='period'){
    if(!/^([2-9]|[12]\d|30)$/.test(arg))throw Error('period 2–30')
    v.life.every=Number(arg)
    return {every:v.life.every}
  }
  if(op==='together'){
    if(!clean(arg)||arg.length<4||arg.length>160)throw Error('请输入 4–160 字非敏感经历')
    const file=l.write('共记','用户主动标记，未独立核实。\n\n'+arg)
    const duplicate=v.life.events.find(e=>e.kind==='用户标记'&&e.links[0]?.file===file)
    if(duplicate)return {id:duplicate.id,file,duplicate:true}
    const id=record(v,l,p,{kind:'用户标记',files:[file]})
    return {id,file}
  }
  if(op==='reflect')return reviewLife(v,l,p,Date.now())
  if(op==='why'){
    const t=v.topics.find(x=>x.name===arg)
    if(!t)throw Error('请指定当前主题')
    const history=effective(v,l).filter(e=>(e.topic===arg||e.diff.some(d=>d.startsWith(arg+' ')))&&['学习','反馈'].includes(e.kind))
    return {topic:arg,weight:t.weight,source:'仅反映程序记录的权重变化，未推测心理动机',
      events:history.slice(-4).map(e=>({id:e.id,kind:e.kind,feedback:e.feedback,delta:e.diff.filter(d=>d.startsWith(arg+' ')),file:e.links[0]?.file}))}
  }
  if(op==='timeline')return timeline(v,l,arg)
  if(op==='ideas')return suggest(v,l,p)
  throw Error('无此操作')
}
