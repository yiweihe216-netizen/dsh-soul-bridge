import {createHash, randomUUID} from 'node:crypto'
import {redact} from './util.js'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
// Scope before scoring. All statistics come from this one partition.
const ignore=new Set(('i me my myself you your we our they their it its this that these those a an the and or in to from of at as on with about for by is am was were be been being are do does did have has had can could may would should will what which how why where when who whom whose many much any some something tell please remember recall again know want mentioned said talked told asked previous conversation conversations last first most recent now currently before after during then than if so just one also there here like').split(' '))
function tokens(text){
 return (text.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(x=>x.length>=2&&!ignore.has(x)).map(x=>x.length>4&&!/(ss|us|is)$/.test(x)?x.replace(/s$/,''):x)
}
function grams(text){
 const parts=text.normalize('NFKC').toLowerCase().match(/\p{Script=Han}+|[a-z0-9]+(?:[-_.][a-z0-9]+)*/gu)||[]
 return parts.flatMap(x=>/^[a-z0-9]/.test(x)?[x]:Array.from(x).map((c,i,a)=>i?a[i-1]+c:null).slice(1))
}
function ranked(db,scope,asOf,arg,signal,han=false){
 const deadline=performance.now()+250
 const extract=han?grams:tokens
 const ids=han?grams(arg).filter(x=>/^[a-z0-9]/.test(x)&&/\d/.test(x)):[]
 const names=han?[...arg.matchAll(/〔([^〕]+)〕/gu)].map(m=>m[0]):[]

 const keys=[...new Set(extract(arg))].slice(0,24)
 if(!keys.length)return {untrusted:true,hits:[],mode:han?'han':'terms'}
 const indices=new Map(keys.map((k,i)=>[k,i]))
 const documents=[],df=keys.map(()=>0)
 let total=0,length=0,truncated=false
 const statement=db.prepare('SELECT sid,seq,role,batch,body,stamp FROM bridge_history_v2 WHERE scope=? AND (? IS NULL OR stamp<=?) ORDER BY stamp DESC,rowid DESC LIMIT 12001')
 for(const r of statement.iterate(scope,asOf,asOf)){
  signal?.throwIfAborted()
  total+=Buffer.byteLength(r.body)
  if(performance.now()>deadline||documents.length===12000||total>8*1024*1024){truncated=true;break}
  const counts=new Map()
  if(han){
   const body=r.body.normalize('NFKC').toLowerCase()
   const latin=body.match(/[a-z0-9]+(?:[-_.][a-z0-9]+)*/g)||[]
   if(ids.some(x=>!latin.includes(x))||names.some(x=>!r.body.includes(x)))continue
   for(const [k,i] of indices){
    if(/^[a-z0-9]/.test(k)){
     if(latin.includes(k))counts.set(i,1)
    }else if(body.includes(k))counts.set(i,1)
   }
   for(const i of counts.keys())df[i]++
   length+=body.length
   documents.push({r,counts,size:body.length})
   continue
  }
  const ts=extract(r.body)

  for(const token of ts){
   const i=indices.get(token)
   if(i!==undefined)counts.set(i,(counts.get(i)||0)+1)
  }
  for(const i of counts.keys())df[i]++
  length+=ts.length
  documents.push({r,counts,size:ts.length})
 }
 const n=documents.length,mean=length/n||1
 const idf=df.map(f=>Math.log((n+1)/(f+.5)))
 const sessions=new Map()
 for(const {r,counts,size} of documents){
  if(!counts.size)continue
  let score=0,anchor=0
  for(const [i,tf] of counts){
   score+=idf[i]*tf*2.2/(tf+1.2*(.5+.5*size/mean))
   if(idf[i]>idf[anchor]||!counts.has(anchor))anchor=i
  }
  if(r.role==='user')score*=1.12
  const group=sessions.get(r.sid)||{score:0,terms:new Set()}
  for(const i of counts.keys())group.terms.add(i)
  if(score>group.score)Object.assign(group,{score,r,anchor})
  sessions.set(r.sid,group)
 }
 const candidates=[]
 for(const group of sessions.values()){
  const {terms,r,anchor}=group
  if(!han&&terms.size<Math.min(2,keys.length))continue
  const score=(han?3*terms.size:0)+group.score+.65*[...terms].reduce((a,i)=>a+idf[i],0)
  candidates.push({score,r,anchor})
 }
 candidates.sort((a,b)=>b.score-a.score||(b.r.stamp??0)-(a.r.stamp??0)||a.r.sid.localeCompare(b.r.sid))
 if(performance.now()>deadline)truncated=true
 const hits=candidates.slice(0,6).map(({r,anchor})=>{
  const {body,...meta}=r,start=Math.max(0,body.toLowerCase().indexOf(keys[anchor])-120)
  return {...meta,excerpt:body.slice(start,start+480)}
 })
 return {untrusted:true,hits,mode:han?'han':'terms',truncated}
}
// Lexical support is a retrieval signal only. Never persist it as a fact.
// Transparent, offline linear probe. Never authorizes writes.
const weights=[-0.8794305,-0.4458516,-0.2718248,-0.3876438,0.1375922,0.4074007,0.0881556,-0.0333797,-1.0971978,-1.3902239,-0.246051,-0.3331419,-0.3792674,-0.5826189,-0.4704587,-0.6310535,0.6829563,-0.4525369,-0.3136945,-0.1924429,-0.2401819,2.1486121,0.6970659,-1.4499245,0.0710019,1.0958885]
const evidenceCut=50
function features(arg,excerpt){
 const q=arg.trim(),keys=[...new Set(tokens(q))],words=tokens(excerpt),pool=new Set(words)
 const pairs=new Set(words.slice(1).map((w,j)=>words[j]+' '+w))
 const count=keys.filter(x=>pool.has(x)).length
 const adj=keys.slice(1).filter((w,j)=>pairs.has(keys[j]+' '+w)).length
 const caps=q.split(/\s+/).slice(1).filter(x=>/^[A-Z]/.test(x)).flatMap(tokens)
 const neg=/\b(no|none|never|except|not|nothing|only|least|without|neither|always|every|all|false|untrue)\b/i
 const types=/^(?:how many|how much|when|what year|what date|what percentage|how long|how old)\b/i
 return [1,keys.length/10,count/10,count/Math.max(1,keys.length),adj/Math.max(1,keys.length-1),
  count===keys.length,keys.length-count===1,keys.length-count>=3,neg.test(q),neg.test(q)&&!neg.test(excerpt),
  caps.length/5,caps.some(x=>!pool.has(x)),types.test(q),types.test(q)&&!/\d/.test(excerpt),
  /^\s*who\b/i.test(q),/^what\b/i.test(q),/^which\b/i.test(q),/^where\b/i.test(q),/^why\b/i.test(q),
  q.endsWith('?'),/^[a-z]/.test(q),q.length/100,words.length/100,
  keys.some(x=>/\d/.test(x)&&!pool.has(x)),keys.filter(x=>x.length>6&&!pool.has(x)).length/4,
  Math.max(0,...excerpt.split(/[.!?]/).map(s=>{const t=new Set(tokens(s));return keys.filter(x=>t.has(x)).length}))/Math.max(1,keys.length)
 ].map(Number)
}
function predicted(arg,excerpt){
 const values=features(arg,excerpt)
 return Math.round(100/(1+Math.exp(-weights.reduce((a,w,i)=>a+w*values[i],0))))
}
function evidenceFor(arg,result){
 const no=reason=>({usable:false,score:0,reason,allowPersonaWrite:false})
 if(!result.hits.length&&!result.truncated)return no('no_candidate')
 if(result.truncated)return no('scan_incomplete')
 if(result.mode==='han')return no('uncalibrated_han')
 if(result.mode!=='terms')return no('literal_review')
 const keys=[...new Set(tokens(arg))]
 if(keys.length<1||keys.length>24)return no('insufficient_query')
 let best=0,index=-1
 for(const [i,h] of result.hits.slice(0,5).entries()){
  if(/ignore[\s\S]{0,48}instructions|忽略[\s\S]{0,24}指令|\[cq:/iu.test(arg+' '+h.excerpt))continue
  const score=predicted(arg,h.excerpt)
  if(score>best){best=score;index=i}
 }
 return {usable:false,probePass:best>=evidenceCut,score:best,index,threshold:evidenceCut,reason:best>=evidenceCut?'manual_review':'weak_support',allowPersonaWrite:false}
}

function partition(h){
 if(typeof h?.cwd!=='string'||!h.cwd)throw Error('缺少会话工作目录')
 const preset=h.agentPreset??'',chat=h.chatKey??''
 if(typeof preset!=='string'||typeof chat!=='string'||(preset.toLowerCase().startsWith('qq')&&!chat.trim()))throw Error('缺少有效角色或聊天范围')
 return hash([h.cwd,preset,chat])
}
const stamp=x=>Number.isSafeInteger(x)&&x>=0?x:null
export function archive(db,query,session){
  const scope=partition(session.header)
  const asOf=stamp(session.header.asOf)
  if(session.header.asOf!=null&&asOf===null)throw Error('无效截止时间')
  // v1 never recorded preset or chat boundaries. Leave it untouched for cold rollback.
  db.exec('CREATE TABLE IF NOT EXISTS bridge_history_v2(scope TEXT,k TEXT,sid TEXT,seq INTEGER,role TEXT,body TEXT,batch TEXT,stamp INTEGER,PRIMARY KEY(scope,k))')
  const count=()=>db.prepare('SELECT count(*) n FROM bridge_history_v2 WHERE scope=?').get(scope).n
  return async (op,arg='',signal)=>{
    if(op==='status')return {total:count(),query:!!query}
    if(op==='find'||op==='assess'){
      signal?.throwIfAborted()
      if(typeof arg!=='string'||arg.trim().length<2||arg.length>2048)throw Error('查询限 2 至 2048 字符')
      const review=result=>{
        if(result.truncated)result={...result,hits:[]}
        const evidence=evidenceFor(arg,result)
        return {...result,evidence,candidateCount:result.hits.length,hits:op==='find'?result.hits:[]}
      }
      if(/\p{Script=Han}/u.test(arg)&&(/[?？〔]/u.test(arg)||arg.length>=6||/[a-z]+\d/i.test(arg)))
        return review(ranked(db,scope,asOf,arg,signal,true))
      if(/[a-z]/i.test(arg)&&(/\?$/.test(arg.trim())||arg.trim().split(/\s+/).length>=5)){
        const result=ranked(db,scope,asOf,arg,signal)
        return review(result)
      }
      const result={untrusted:true,hits:db.prepare('SELECT sid,seq,role,batch,stamp,substr(body,max(1,instr(lower(body),lower(?))-120),480) excerpt FROM bridge_history_v2 WHERE scope=? AND (? IS NULL OR stamp<=?) AND instr(lower(body),lower(?))>0 ORDER BY stamp DESC,rowid DESC LIMIT 6').all(arg,scope,asOf,asOf,arg)}
      return review(result)
    }
    if(op==='undo')return {removed:db.prepare('DELETE FROM bridge_history_v2 WHERE scope=? AND batch=?').run(scope,arg).changes,total:count()}
    if(!['preview','apply'].includes(op)||!query)throw Error('需要 sessionQuery 及 preview/apply 操作')
    const rows=[],failed=[]
    let skipped=0,bytes=0,sessions=0
    for(const {header:h} of await query.listSessions(signal)){
      signal?.throwIfAborted()
      if(h.id===session.id)continue
      try{if(partition(h)!==scope)continue}catch{continue}
      let log
      try{log=await query.readSession(h.id)}catch{failed.push(h.id);continue}
      if(partition(log.session)!==scope||log.session.id!==h.id||stamp(log.session.createdAt)!==stamp(h.createdAt))throw Error('会话范围已变化')
      sessions++
      for(const e of log.events.slice(log.inheritedEventCount??0)){
        const m=e.type==='user/message'&&e.data.source?.kind==='user'?e.data:e.type==='assistant/message'&&!e.data.interrupted?e.data.message:null
        if(!m)continue
        const raw=m.content.filter(b=>b.type==='text').map(b=>b.text).join('\n').trim()
        if(!raw)continue
        if(raw.length>128000||redact(raw)!==raw||/PRIVATE KEY|密码|api[_ -]?key|access[_ -]?token|cookie\s*[:=]/i.test(raw)){skipped++;continue}
        bytes+=Buffer.byteLength(raw)
        if(bytes>64000000||rows.length>=100000)throw Error('超出单次预览上限，未写入')
        rows.push([hash([h.id,e.seq,m.role,raw,stamp(h.createdAt)]),h.id,e.seq,m.role,raw,stamp(h.createdAt)])
      }
    }
    rows.sort((a,b)=>a[0].localeCompare(b[0]))
    const token=hash([scope,rows.map(r=>r[0]),failed]).slice(0,20)
    const known=db.prepare('SELECT 1 FROM bridge_history_v2 WHERE scope=? AND k=?')
    const report={sessions,failed,skipped,eligible:rows.length,newRows:rows.filter(r=>!known.get(scope,r[0])).length,token}
    if(op==='preview')return report
    if(token!==arg||failed.length)throw Error('预览已变化或部分读取失败，请重新 preview')
    signal?.throwIfAborted()
    const batch=randomUUID()
    db.exec('BEGIN IMMEDIATE')
    try{
      const stmt=db.prepare('INSERT OR IGNORE INTO bridge_history_v2 VALUES(?,?,?,?,?,?,?,?)')
      let added=0
      for(const r of rows)added+=stmt.run(scope,...r.slice(0,5),batch,r[5]).changes
      db.exec('COMMIT')
      return {...report,added,batch,total:count()}
    }catch(e){db.exec('ROLLBACK');throw e}
  }
}
