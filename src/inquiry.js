import {hash} from './util.js'

const compact=x=>x.replace(/\s+/gu,'').toLowerCase()
const line=(x,max,clean)=>typeof x==='string'&&x.trim().length>=4&&x.length<=max&&!/[\r\n]/.test(x)&&clean(x)
export function summary(item,lib){
  const intact=item.records.filter(r=>lib.digest(r.file)===r.digest)
  const valid=intact.filter(r=>lib.available(r.file))
  const yes=valid.filter(r=>r.side==='支持').length,no=valid.length-yes
  const status=yes&&no?'证据冲突':yes?'仅有支持':no?'仅有反例':'等待材料'
  const question=yes&&no?'双方的样本、条件和衡量方法有何不同？':
    yes?'哪些条件下这个判断会失效？':no?'有没有符合相同条件的支持材料？':'有哪些可以核对的原始记录？'
  return {topic:item.topic,claim:item.claim,status,yes,no,inactive:intact.length-valid.length,stale:item.records.length-intact.length,question,
    next:item.next,notes:valid.map(r=>({side:r.side,file:r.file}))}
}
export function focus(v,lib,topic){
  const entry=v.inquiries?.find(e=>e.topic===topic)
  if(!entry)return null
  const {claim,status,question,next}=summary(entry,lib)
  return {claim,status,question,next}
}
export function review(v,lib,{topic,source,selected,answer,date,ref},clean){
  if(source!=='local')return null
  const list=v.inquiries??=[]
  let item=list.find(e=>e.topic===topic)
  const tagged=selected.title.match(/(?:^|\n)命题[：:]([^｜\n]+)｜(支持|反例)｜([^\n]+)/u)
  const proposal=tagged?{claim:tagged[1].trim(),side:tagged[2],quote:tagged[3].trim()}:answer
  if(!proposal||!line(proposal.claim,96,clean))return null
  const claim=proposal.claim.trim()
  if(!item){
    if(list.length>=12||!claim.includes(topic))return null
    item={topic,claim,records:[]}
    list.push(item)
  }
  if(item.claim!==claim)return summary(item,lib)
  const {side,quote}=proposal
  const digest=lib.digest(selected.url)
  const old=item.records.find(r=>r.file===selected.url)
  const prior=summary(item,lib)
  let accepted=false
  if(['支持','反例'].includes(side)&&line(quote,120,clean)&&selected.title.includes(quote)
     &&digest&&digest===selected.digest&&compact(quote).length>=6
     &&(!old||old.digest!==digest)){
    const key=hash(compact(quote))
    const live=item.records.filter(r=>lib.digest(r.file)===r.digest)
    if(live.length<24&&!live.some(r=>r.key===key||r.digest===digest)){
      item.records=[...live,{side,file:selected.url,digest,key}]
      accepted=true
    }
  }
  if(line(answer?.question,90,clean))item.next=answer.question
  const result=summary(item,lib)
  const text=[date,topic+' · '+item.claim,prior.status+' → '+result.status,
    accepted?side+' · '+selected.url+'\n\n摘录：'+quote:'本轮没有新增可核对的立场材料。',
    '后续核查：'+result.question,item.next||'',ref,'自动归类仅供复核，材料数量不表示可信度。']
  item.note=lib.write('思考',text.filter(Boolean).join('\n\n'))
  return result
}
