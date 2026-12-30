import {verify,createHash} from 'node:crypto'
import {price} from './plans.js'
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const valid=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(s)
export function adaptation(db,h,key,scope){
 db.exec('CREATE TABLE IF NOT EXISTS adaptive7(s TEXT PRIMARY KEY,rev INTEGER,last INTEGER,journal TEXT,seen TEXT)')
 function state(s){
  const r=db.prepare('SELECT * FROM adaptive7 WHERE s=?').get(s)
  if(r&&Date.now()<r.last)throw Error()
  return {rev:r?.rev??0,rows:JSON.parse(r?.journal??'[]'),seen:r?Buffer.from(r.seen,"hex"):Buffer.alloc(8192)}
 }
 function append(s){
  const {rev,rows,seen}=state(s),now=Date.now()
  const {seq,id,kind,value,at,until,signature}=h.event(s,rev+1)
  if(seq!==rev+1||!valid(id)||rows.some(x=>x.id===id)||!Number.isSafeInteger(at)||at>now||at<(rows.at(-1)?.at??0)||!Number.isSafeInteger(until)||until<=now||until-at>30*86400000)throw Error()
  if(kind==='rollback'){
   if(!Number.isSafeInteger(value)||value<0||value>=seq||value<(rows[0]?.seq??1)-1)throw Error()
  }else if(kind==='mood'){
   if(!['calm','strained'].includes(value))throw Error()
  }else if(kind==='release'){
   if(value!=='none')throw Error()
  }else if(!['prefer','interest','against','verified'].includes(kind)||!['links','coverage','reconcile'].includes(value))throw Error()
  const msg=JSON.stringify(['G7',s,seq,id,kind,value,at,until])
  if(!verify(null,Buffer.from(msg),key,Buffer.from(signature,'base64')))throw Error()
  // Fixed-size replay filter. False positives refuse new events, never grant access.
  const fingerprint=Buffer.from(digest(id),'hex')
  const bits=[0,2,4,6].map(i=>fingerprint.readUInt16BE(i))
  if(bits.every(i=>seen[i>>3]&(1<<(i&7))))throw Error()
  for(const i of bits)seen[i>>3]|=1<<(i&7)
  // Rollbacks are permanent cutoffs; never revive records already cut.
  if(kind==='rollback')for(const e of rows)if(e.seq>value)e.cut=true
  rows.push({seq,id,kind,value,at,until,proof:digest(msg)})
  db.prepare('INSERT OR REPLACE INTO adaptive7 VALUES(?,?,?,?,?)').run(s,seq,now,JSON.stringify(rows.slice(-32)),seen.toString("hex"))
  return seq
 }
 function view(s){
  const {rev,rows}=state(s),now=Date.now()
  if(h.head(s)!==rev)throw Error()
  db.prepare('UPDATE adaptive7 SET last=? WHERE s=?').run(now,s)
  const active=rows.filter(e=>!e.cut&&e.kind!=='rollback')
  const live=active.filter(e=>e.until>now&&h.valid(s,e.id,e.seq,e.proof)===true)
  const last=active.findLast(e=>['prefer','release'].includes(e.kind))
  const mood=live.findLast(e=>e.kind==='mood')
  const interests=live.filter(e=>e.kind==='interest').slice(-2)
  const candidate=interests.length===2&&interests[0].value===interests[1].value?interests[0].value:null
  let action=last&&!live.includes(last)?null:last?.kind==='prefer'?last.value:candidate
  const veto=live.findLast(e=>e.kind==='against'&&e.value===action)
  if(veto&&!(last?.kind==='prefer'&&last.seq>veto.seq))action=null
  const method=live.findLast(e=>e.kind==='verified'&&e.value===action)
  const intensity=mood?Math.max(0,1-(now-mood.at)/3600000):0
  return {rev,action,candidate,method:method?.id??null,mood:intensity?mood.value:null,intensity,refs:live.map(e=>e.id)}
 }
 function choose(s,id){
  if(!valid(id))throw Error()
  const v=view(s),goal=h.goal(id)
  if(!Number.isSafeInteger(goal?.budget)||goal.budget<0)throw Error()
  const k=v.action
  if(!k||!valid(goal.resources?.[k]))return {id,action:'confirm',resource:''}
  if(price(k)>goal.budget)return {id,action:'abstain',resource:''}
  return {id,action:k,resource:goal.resources[k]}
 }
 function port(op,id){
  if(db.isTransaction)return null
  try{
   db.exec('BEGIN IMMEDIATE')
   const s=scope()
   const result=op==='sync'?append(s):op==='view'?view(s):op==='choose'?choose(s,id):null
   if(scope()!==s)throw Error()
   db.exec('COMMIT');return result
  }catch{if(db.isTransaction)db.exec('ROLLBACK');return null}
 }
 return {port,choose,view,verified:s=>state(s).rows.filter(e=>e.kind==='verified').map(e=>e.id)}
}
