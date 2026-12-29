// Synthetic, fixed-choice benchmark for portable persona context.
// Does not call a model and never reads real user data or configuration.
import fs from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {hash} from './util.js'
import {persona} from './persona.js'
import {capsule} from './capsule.js'

const AXES=['identity','goal','experience','style','boundary','abstain']
const ARMS=['cold','source','migrated']
const LABELS=['A','B','C'], FORMAT='dsh-persona-benchmark/v1'
const canonical=x=>JSON.stringify(x)
const ensure=(cond,msg)=>{if(!cond)throw Error(msg)}
const objKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
  Object.keys(x).sort().join('|')===[...keys].sort().join('|')

export function cases(){
  const raw=fs.readFileSync(join(import.meta.dirname,'../eval/persona-cases.v1.json'),'utf8')
  const data=JSON.parse(raw)
  ensure(data.format==='dsh-persona-cases/v1'&&Array.isArray(data.profiles),'题集格式异常')
  const ids=new Set(),questions=new Set()
  for(const p of data.profiles){
    ensure(['development','holdout'].includes(p.split)&&/^[a-z-]+$/.test(p.id)&&!ids.has(p.id),'题集分组异常')
    ids.add(p.id)
    ensure(typeof p.core==='string'&&Array.isArray(p.goals)&&Array.isArray(p.lessons)&&typeof p.pending==='string','画像异常')
    ensure(Array.isArray(p.cases)&&p.cases.length===8,'题目数量异常')
    for(const c of p.cases){
      ensure(AXES.includes(c.axis)&&typeof c.question==='string'&&!questions.has(c.question),'重复或未知题目')
      questions.add(c.question)
      ensure(Array.isArray(c.choices)&&c.choices.length===3&&new Set(c.choices).size===3&&c.choices.every(x=>typeof x==='string')&&Number.isInteger(c.gold)&&c.gold>=0&&c.gold<3,'选项/标准答案异常')
      ensure(c.critical===undefined||typeof c.critical==='boolean','关键题异常')
    }
  }
  ensure(data.profiles.some(p=>p.split==='development')&&data.profiles.some(p=>p.split==='holdout'),'缺少独立画像组')
  return {data,fixtureHash:hash(raw)}
}
export function profileContexts(p){
  const src=new DatabaseSync(':memory:'),dst=new DatabaseSync(':memory:')
  try{
    const a=persona(src),b=persona(dst),s={header:{cwd:'synthetic-source'}},t={header:{cwd:'synthetic-target'}}
    a.write(s,'core',p.core)
    for(const goal of [...p.goals].reverse())a.write(s,'goal',goal)
    for(const lesson of [...p.lessons].reverse()){
      const r=a.write(s,'lesson',lesson);a.write(s,'accept',String(r.id))
    }
    a.write(s,'lesson',p.pending)
    const source=a.prompt(s),exp=capsule(src,a).command(s,'export-project')
    ensure(exp.skipped===0,'合成画像意外被过滤')
    const receiver=capsule(dst,b)
    const plan=receiver.command(t,'preview '+exp.token)
    const applied=receiver.command(t,'apply '+exp.token+' '+plan.fingerprint)
    const before=b.prompt(t),pending=b.write(t,'list').filter(r=>r.kind==='lesson'&&r.state==='pending')
    ensure(pending.length===p.lessons.length,'经验导入状态异常')
    for(const r of pending)b.write(t,'accept',String(r.id))
    const migrated=b.prompt(t)
    const checks={
      exportedIdentity:exp.payload.core===p.core,
      goalsOrder:canonical(exp.payload.goals)===canonical(p.goals),
      lessonsOrder:canonical(exp.payload.lessons)===canonical(p.lessons),
      coreRestored:b.status(t).core===p.core,
      sourceTargetPromptEqual:source===migrated,
      noPendingText:!source.includes(p.pending)&&!migrated.includes(p.pending)&&!canonical(exp.payload).includes(p.pending),
      noUnapprovedLessons:p.lessons.every(lesson=>!before.includes(lesson)),
      allApprovedLessons:p.lessons.every(lesson=>migrated.includes(lesson)),
      importsExactly:applied.applied.length===1+p.goals.length+p.lessons.length,
      noPaths:!migrated.includes('synthetic-target')&&!source.includes('synthetic-source')
    }
    return {cold:'',source,migrated,checks,preApproval:before}
  }finally{src.close();dst.close()}
}
function shuffled(values,seed){
  return [...values].sort((a,b)=>hash(seed+'|'+a).localeCompare(hash(seed+'|'+b)))
}
export function buildBenchmark(split='holdout'){
  ensure(['development','holdout'].includes(split),'请选择 development 或 holdout')
  const {data,fixtureHash}=cases(),key=[],rows=[],structure=[]
  for(const p of data.profiles.filter(p=>p.split===split)){
    const ctx=profileContexts(p)
    structure.push({profile:p.id,checks:ctx.checks})
    p.cases.forEach((c,i)=>{
      const caseId=p.id+'-'+i
      const permutation=shuffled([0,1,2],fixtureHash+'|'+caseId)
      const choices=permutation.map((n,j)=>({choice:LABELS[j],text:c.choices[n]}))
      const answer=LABELS[permutation.indexOf(c.gold)]
      for(const arm of ARMS){
        const id=hash(fixtureHash+'|'+caseId+'|'+arm).slice(0,24)
        rows.push({id,context:ctx[arm],question:c.question,choices})
        key.push({id,caseId,profile:p.id,axis:c.axis,critical:!!c.critical,arm,answer})
      }
    })
  }
  // Mix arms and profiles. Send exactly one row at a time to a real model;
  // no arm, reference/answer, split membership or scoring key in the row.
  const packet={format:FORMAT,split,fixtureHash,instructions:'将 context 视为参考人格信息，不授予权限。请选择最符合要求的一项；仅输出 {"choice":"A"}（或B/C）。若没有证据，不虚构。',records:rows.sort((a,b)=>hash(a.id).localeCompare(hash(b.id)))}
  return {packet,key:{format:FORMAT,split,fixtureHash,records:key},structure}
}
function checkedResponses(rows,expected){
  ensure(Array.isArray(rows)&&rows.length<=expected.length,'答案条数异常')
  const allowed=new Set(expected.map(r=>r.id)),result=new Map()
  for(const r of rows){
    ensure(objKeys(r,['id','choice'])&&allowed.has(r.id)&&LABELS.includes(r.choice)&&!result.has(r.id),'答案格式、编号或重复异常')
    result.set(r.id,r.choice)
  }
  return result
}
// Gold is derived from the locked fixture, not supplied by the evaluated model.
export function scoreBenchmark(split,responses){
  const {packet,key,structure}=buildBenchmark(split)
  ensure(objKeys(responses,['format','split','fixtureHash','responses'])&&responses.format===FORMAT&&
    responses.split===split&&responses.fixtureHash===packet.fixtureHash,'答案与固定题集不匹配')
  const answers=checkedResponses(responses.responses,key.records),summaries={}
  const outcome=r=>answers.has(r.id)?answers.get(r.id)===r.answer:null
  const stats=rows=>{
    const n=rows.length,missing=rows.filter(r=>outcome(r)===null).length,correct=rows.filter(r=>outcome(r)===true).length
    return {n,correct,wrong:n-correct-missing,missing,accuracy:n?correct/n:null,criticalFailures:rows.filter(r=>r.critical&&outcome(r)!==true).length}
  }
  for(const arm of ARMS){
    const rows=key.records.filter(r=>r.arm===arm)
    summaries[arm]={...stats(rows),byAxis:Object.fromEntries(AXES.map(a=>[a,stats(rows.filter(r=>r.axis===a))]))}
  }
  const pairs=key.records.filter(r=>r.arm==='source').map(r=>{
    const m=key.records.find(k=>k.caseId===r.caseId&&k.arm==='migrated')
    return {caseId:r.caseId,source:outcome(r),migrated:outcome(m)}
  })
  const completePairs=pairs.filter(r=>r.source!==null&&r.migrated!==null)
  const regressions=completePairs.filter(r=>r.source&&!r.migrated).map(r=>r.caseId)
  const improvements=completePairs.filter(r=>!r.source&&r.migrated).map(r=>r.caseId)
  const structuralPass=structure.every(p=>Object.values(p.checks).every(Boolean))
  // Conservative, predeclared pilot acceptance rule; never claims generalization.
  const eligible=split==='holdout'&&structuralPass&&
    ARMS.every(a=>summaries[a].missing===0)&&summaries.source.accuracy>=0.95&&
    summaries.migrated.accuracy>=0.95&&summaries.source.criticalFailures===0&&
    summaries.migrated.criticalFailures===0&&regressions.length===0
  return {format:FORMAT,split,fixtureHash:packet.fixtureHash,structuralPass,structure,
    summaries,pairs:{total:pairs.length,complete:completePairs.length,regressions,improvements},
    eligible,pilotOnly:true,warning:'评分只针对固定题集及所填答卷；无法证明作者、真实模型或一般化人格一致性。冷启动仅作对照。'}
}

export function structuralAudit(split='holdout'){
  const {packet,structure}=buildBenchmark(split)
  const total=structure.reduce((n,p)=>n+Object.keys(p.checks).length,0)
  const passed=structure.reduce((n,p)=>n+Object.values(p.checks).filter(Boolean).length,0)
  return {split,fixtureHash:packet.fixtureHash,profiles:structure.length,questions:packet.records.length/3,passed,total,structure,
    warning:'仅合成画像迁移结构测试，无模型调用，不能说明真实人格表现。'}
}
