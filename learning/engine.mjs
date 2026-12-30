import {createHash} from 'node:crypto'
import {roleStorage} from '../package/src/roles.js'
import {grade,input} from './judge.mjs'
const kinds=['stock','desk','clock']
const valid=(k,n)=>Number.isInteger(n)&&({stock:n>=1&&n<=100,desk:n>=0&&n<=10,clock:n>=-720&&n<=840})[k]
function execute(k,x,v){
 if(!kinds.includes(k)||!Number.isInteger(x)||x<0||x>({stock:10000,desk:10,clock:1439})[k])throw Error('unsupported')
 if(k==='stock')return x*(v??1)
 if(k==='desk')return x>=(v??11)?'red':'blue'
 return (x+(v??0)+1440)%1440
}
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export function bind(db,host){
 const roles=roleStorage(db)
 function identity(){
  if(host.capability!=='local-probe')throw Error('disabled')
  const {principal,cwd,chatKey,preset,incarnation}=host.current()
  const ids=[principal,cwd,chatKey,preset,incarnation]
  if(ids.some(x=>typeof x!=='string'||!x||x.trim()!==x)||!/^qq-[a-z0-9-]+$/.test(preset))throw Error('identity')
  const row=roles.get(preset)
  if(row?.agentPreset!==preset)throw Error('binding')
  const {displayName,updated,revision,...core}=row
  return hash([ids,core])
 }
 const key=identity()
 db.exec('PRAGMA busy_timeout=1500;CREATE TABLE IF NOT EXISTS g2(k TEXT PRIMARY KEY,s TEXT);CREATE TABLE IF NOT EXISTS g2_audit(seq INTEGER PRIMARY KEY,k TEXT,op TEXT,s TEXT)')
 function run(op,fn){
  db.exec('BEGIN IMMEDIATE')
  try{
   if(identity()!==key)throw Error('scope')
   const s=JSON.parse(db.prepare('SELECT s FROM g2 WHERE k=?').get(key)?.s??'null')??{last:0,spent:0,events:[],jobs:[]}
   const now=host.now()
   if(!Number.isSafeInteger(now)||now<s.last)throw Error('clock')
   s.last=now
   function refresh(){
    for(const j of s.jobs){
     if(!['queued','testing','active'].includes(j.state))continue
     const live=s.events.filter(e=>e.kind===j.kind&&!e.revoked&&e.until>now)
     if(j.refs.some(id=>!live.some(e=>e.id===id)))j.state='invalidated'
     else if(live.some(e=>e.value!==j.value))j.state='conflict'
    }
   }
   refresh()
   const result=fn(s,now,refresh)
   if(identity()!==key)throw Error('scope')
   const data=JSON.stringify(s)
   db.prepare('INSERT OR REPLACE INTO g2 VALUES(?,?)').run(key,data)
   if(op)db.prepare('INSERT INTO g2_audit(k,op,s) VALUES(?,?,?)').run(key,op,data)
   db.exec('COMMIT');return result
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return Object.freeze({
  status:()=>run(null,s=>s),
  record:id=>run('observe',(s,now,refresh)=>{
   if(!Number.isSafeInteger(id)||id<1||s.events.length>=48||s.events.some(e=>e.id===id))throw Error('event')
   const {kind,value,source,until}=host.evidence(id,key)
   if(!kinds.includes(kind)||!valid(kind,value)||typeof source!=='string'||!/^S[0-9]{1,6}$/.test(source)||!Number.isSafeInteger(until)||until<=now)throw Error('invalid')
   s.events.push({id,kind,value,source,at:now,until})
   refresh()
   const live=s.events.filter(e=>e.kind===kind&&!e.revoked&&e.until>now)
   if(s.jobs.some(j=>j.kind===kind&&['active','testing','queued'].includes(j.state)))return
   if(live.some(e=>e.value!==value)||new Set(live.map(e=>e.source)).size<2||s.spent>=12)return
   s.jobs.push({version:s.jobs.length+1,kind,value,refs:live.map(e=>e.id),state:'queued',checks:[]})
  }),
  revoke:id=>run('withdraw',(s,now,refresh)=>{
   const e=s.events.find(x=>x.id===id)
   if(!e)throw Error('unknown')
   e.revoked=true;refresh()
  }),
  request:()=>run(null,s=>{
   const j=s.jobs.find(j=>j.state==='queued')
   if(!j)return null
   return {kind:j.kind,version:j.version,observations:s.events.filter(e=>j.refs.includes(e.id))}
  }),
  // Only JSON crosses the proposal boundary. No function, grant, label or query.
  submit:json=>run('proposal',s=>{
   const j=s.jobs.find(j=>j.state==='queued')
   if(!j||s.spent>=12)throw Error('idle')
   s.spent++
   let p
   try{if(typeof json==='string'&&json.length<=128)p=JSON.parse(json)}catch{}
   if(!p||Object.keys(p).sort().join()!=='value,version'||p.version!==j.version||j.value!==p.value)j.state='rejected'
   else j.state='testing'
   if(s.spent===12)for(const t of s.jobs)if(['queued','testing'].includes(t.state))t.state='exhausted'
   return j.state
  }),
  step:()=>run('probe',s=>{
   const j=s.jobs.find(j=>j.state==='testing')
   if(!j||s.spent>=12)throw Error('idle')
   s.spent++
   const k=j.kind,i=j.checks.length,x=input(k,i)
   j.checks.push({i,base:grade(k,i,execute(k,x)),candidate:grade(k,i,execute(k,x,j.value))})
   if(j.checks.length===3)j.state=j.checks.every(r=>r.candidate)&&j.checks.filter(r=>!r.base).length>=2?'active':'no_gain'
   if(s.spent===12)for(const t of s.jobs)if(['queued','testing'].includes(t.state))t.state='exhausted'
   return j.state
  }),
  act:(k,x)=>run(null,s=>execute(k,x,s.jobs.find(j=>j.kind===k&&j.state==='active')?.value))
 })
}
