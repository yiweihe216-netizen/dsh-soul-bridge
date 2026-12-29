import {hash} from './util.js'
import {fingerprint} from './catalog.js'

const policies=['base','heading','strict']
const days=86400000
export function rankBoost(policy,title,query,exact,hits,total,mode){
  if(policy==='strict'&&mode!=='pin'&&!exact&&hits*2<total)return null
  if(policy==='heading'&&exact&&title.toLowerCase().includes(query.toLowerCase()))return 1
  return 0
}
export function current(v){
  const e=v.evaluation
  return e?.auto&&policies.includes(e.active)?e.active:'base'
}
function init(v){
  return v.evaluation??={auto:false,active:'base',cases:[],history:[],next:0}
}
function grade(rows,policy){
  const n=rows.length,positive=rows.filter(r=>r.expected),negative=rows.filter(r=>!r.expected)
  const ok=rows.filter(r=>r[policy].ok).length
  const ratio=(good,total)=>total?{good,total}:null
  return {n,ok,top1:ratio(positive.filter(r=>r[policy].ok).length,positive.length),
    top3:ratio(positive.filter(r=>r[policy].any).length,positive.length),
    falseHits:negative.length?{count:negative.filter(r=>!r[policy].ok).length,total:negative.length}:null}
}
function declines(rows,k){
  return rows.filter(r=>(r.base.ok&&!r[k].ok)||(r.base.any&&!r[k].any)).map(r=>r.id)
}
function score(cases,lib){
  lib.refresh()
  return cases.map(c=>{
    const r={id:c.id,set:c.set,expected:c.expected}
    if(c.expected&&(!lib.available(c.file)||lib.digest(c.file)!==c.digest))return {...r,stale:true}
    for(const k of policies){
      const files=lib.find(c.query,false,new Set(),true,false,k)
      const match=x=>x?.key===c.expected
      r[k]={ok:c.expected?match(files[0]):!files.length,any:c.expected?files.some(match):false}
    }
    return r
  })
}
export function evaluate(v,lib,now=Date.now()){
  const e=init(v),previous=current(v)
  const rows=score(e.cases,lib)
  const stale=rows.filter(r=>r.stale).map(r=>r.id)
  const valid=rows.filter(r=>!r.stale),train=valid.filter(r=>r.set==='train'),hold=valid.filter(r=>r.set==='hold')
  const result=Object.fromEntries(policies.map(k=>[k,{train:grade(train,k),hold:grade(hold,k),losses:declines(valid,k)}]))
  // Select on training cases only. Never substitute a runner-up after checking holdout.
  const pick=policies.slice(1).filter(k=>!declines(train,k).length&&result[k].train.ok>result.base.train.ok)
    .sort((a,b)=>result[b].train.ok-result[a].train.ok)[0]
  const ready=!stale.length&&train.length>=3&&hold.length>=3
  const pass=ready&&pick&&!result[pick].losses.length&&result[pick].hold.ok>result.base.hold.ok
  let decision='保留基线'
  if(previous!=='base'){
    const keep=ready&&!result[previous].losses.length&&result[previous].train.ok>result.base.train.ok&&result[previous].hold.ok>result.base.hold.ok
    if(!keep){e.active='base';e.auto=false;decision='已回滚并暂停自动切换'}
    else decision='保留当前策略'
  }else if(pass&&e.auto){e.active=pick;decision='已启用候选'}
  else if(pass)decision='只评估，候选通过'
  else if(!ready)decision=stale.length?'材料失效，禁止切换':'每组至少三题'
  else if(pick)decision='验证未通过'
  const report={at:new Date(now).toISOString(),previous,candidate:pick||null,active:current(v),decision,stale,result}
  e.history=[...e.history,report].slice(-12);e.next=now+days
  return report
}
export function scheduled(v,lib,now){
  const e=v.evaluation
  if(!e?.auto||now<e.next)return
  try{evaluate(v,lib,now)}
  catch{
    e.active='base';e.auto=false
    e.history=[...e.history,{at:new Date(now).toISOString(),decision:'评估异常，回到基线并暂停',active:'base'}].slice(-12)
  }
}
export function command(v,l,op,arg,clean){
  const e=init(v)
  if(op==='audit')return evaluate(v,l)
  if(op==='metrics'){
    const samples=e.history.at(-1)||null
    return {active:current(v),auto:e.auto,next:e.next,cases:e.cases.length,last:samples,changes:e.history.map(x=>[x.at,x.decision,x.active]),rounds:v.telemetry||null}
  }
  if(op==='cases')return e.cases.map(({id,set,query,file})=>({id,set,query,file}))
  if(op==='tune'){
    if(!['on','off'].includes(arg))throw Error('tune on 或 off')
    if(arg==='off'){
      const previous=current(v)
      e.auto=false;e.active='base'
      const record={at:new Date().toISOString(),previous,decision:'手动恢复基线',active:'base'}
      e.history=[...e.history,record].slice(-12)
      return record
    }
    e.auto=true
    return evaluate(v,l)
  }
  if(op==='uncase'){
    if(!e.cases.some(c=>c.id===arg))throw Error('题号不存在')
    e.cases=e.cases.filter(c=>c.id!==arg)
    return evaluate(v,l)
  }
  if(e.cases.length>=60)throw Error('每项目最多 60 题，请先移除旧题')
  const parts=arg.split('|').map(x=>x.trim())
  const [query,file]=parts
  if(parts.length!==2||!clean(query)||query.length<2||query.length>80||!file||!/[\p{L}\p{N}]/u.test(query))throw Error('用法：train 关键词 | 文件名.md 或 NONE')
  const id=hash(query.replace(/\s/g,'').toLowerCase()).slice(0,10)
  if(e.cases.some(c=>c.id===id))throw Error('重复问题，不能跨组重复使用')
  let digest=null,expected=null
  if(file!=='NONE'){
    if(!clean(file)||!l.available(file)||file.startsWith('整理-'))throw Error('需要有效、可检索的笔记')
    digest=l.digest(file)
    expected=fingerprint(l.excerptForTest(file,digest))
    if(e.cases.some(c=>c.expected===expected&&c.set!==op))throw Error('同文不能跨组使用')
  }
  e.cases.push({id,set:op,query,file,digest,expected})
  e.next=0
  return {id,set:op,report:e.auto?evaluate(v,l):undefined}
}
