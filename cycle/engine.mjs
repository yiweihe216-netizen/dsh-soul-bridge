// Privileged, isolated bootstrap only. No message or tool bindings.
import {createHash} from 'node:crypto'
import {roleStorage} from '../package/src/roles.js'
const iso=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/
export function choose(pair,method){
 if(!Array.isArray(pair)||pair.length!==2||!pair.every(x=>typeof x==='string'&&iso.test(x)&&Number.isFinite(Date.parse(x))))throw Error('invalid date')
 const [a,b]=method==='instant'?pair.map(Date.parse):pair
 return a<=b?0:1
}
export function connect(db,authority){
 if(authority?.allow!=='offline-deadline-trial')throw Error('disabled')
 const roles=roleStorage(db)
 db.exec(`PRAGMA busy_timeout=2000;
 CREATE TABLE IF NOT EXISTS g1(scope TEXT PRIMARY KEY,state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS g1_events(id INTEGER PRIMARY KEY,scope TEXT,event TEXT,state TEXT);`)
 function scope(){
  const {agentPreset:r,cwd,chatKey,principal}=authority.current()??{}
  if(![r,cwd,chatKey,principal].every(x=>typeof x==='string'&&x.trim()===x&&x)||!/^qq-[a-z0-9-]+$/.test(r))throw Error('invalid identity')
  const role=roles.get(r)
  if(!role||role.agentPreset!==r)throw Error('unbound role')
  return createHash('sha256').update(JSON.stringify([principal,cwd,chatKey,r,role.revision])).digest('hex')
 }
 const key=scope()
 function tx(event,fn){
  db.exec('BEGIN IMMEDIATE')
  try{
   if(authority.allow!=='offline-deadline-trial'||scope()!==key)throw Error('scope changed')
   const s=JSON.parse(db.prepare('SELECT state FROM g1 WHERE scope=?').get(key)?.state??'null')??{version:0,method:'literal',jobs:[],events:[],seen:[]}
   const result=fn(s)
   if(event){
    if(authority.allow!=='offline-deadline-trial'||scope()!==key)throw Error('scope changed')
    const data=JSON.stringify(s)
    db.prepare('INSERT OR REPLACE INTO g1 VALUES(?,?)').run(key,data)
    db.prepare('INSERT INTO g1_events(scope,event,state) VALUES(?,?,?)').run(key,event,data)
   }
   db.exec('COMMIT');return result
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 function fresh(s,j){
  try{
   return [...j.support,...j.probes].every(id=>{
    const old=s.events.find(x=>x.id===id),e=authority.read(id)
    return !old.revoked&&e.session===old.session&&e.at===old.at&&JSON.stringify(e.pair)===old.ordered&&authority.grade(id)===old.expected
   })
  }catch{return false}
 }
 const running=s=>s.jobs.find(j=>['queued','testing'].includes(j.status))
 function invalidate(s,j,reason){
  j.status=reason
  if(s.method!=='literal'){s.version++;s.method='literal'}
 }
 return Object.freeze({
  state:()=>tx(null,s=>s),
  act:pair=>tx(null,s=>{
   const j=s.jobs.find(x=>x.status==='accepted')
   return choose(pair,j&&fresh(s,j)?s.method:'literal')
  }),
  // No model-supplied score. The trusted fixture supplies observed deadlines.
  observe:id=>tx('observe',s=>{
   const e=authority.read(id)
   if(!e||!Number.isSafeInteger(e.at)||!Number.isSafeInteger(id)||id<1||typeof e.session!=='string'||!e.session||e.session.length>64||s.seen.includes(id)||s.seen.length>=64)throw Error('invalid event')
   if(e.at<=(s.events.at(-1)?.at??0))throw Error('out of order')
   const a=choose(e.pair,'literal'),b=choose(e.pair,'instant')
   const expected=authority.grade(id)
   if(![0,1].includes(expected))throw Error('missing outcome')
   const fingerprint=JSON.stringify([...e.pair].sort())
   if(s.events.some(x=>x.session===e.session||x.fingerprint===fingerprint))throw Error('duplicate')
   s.seen.push(id)
   const entry={id,session:e.session,at:e.at,fingerprint,ordered:JSON.stringify(e.pair),expected,base:a===expected,proposal:b===expected}
   s.events.push(entry)
   const accepted=s.jobs.find(j=>j.status==='accepted')
   if(accepted&&entry.base&&!entry.proposal){invalidate(s,accepted,'counterexample');return}
   const errors=s.events.filter(x=>!x.revoked&&!x.used&&!x.base&&x.proposal)
   if(!accepted&&!running(s)&&errors.length>=2&&s.jobs.length<3){
    const support=errors.slice(-2)
    support.forEach(x=>x.used=true)
    s.jobs.push({id:s.jobs.length+1,goal:'reduce wrong deadline choices',hypothesis:'compare UTC instants',support:support.map(x=>x.id),after:e.at,status:'queued',probes:[],attempts:0,budget:6})
   }
  }),
  step:()=>tx('step',s=>{
   const j=running(s)
   if(!j)throw Error('idle')
   if(j.status==='queued'){j.status='testing';return 'planned'}
   const x=s.events.find(e=>!e.revoked&&!e.used&&e.at>j.after)
   if(!x)throw Error('awaiting evidence')
   j.attempts++
   try{
    const e=authority.read(x.id)
    const expected=authority.grade(x.id)
    if(![0,1].includes(expected)||JSON.stringify([...e.pair].sort())!==x.fingerprint||e.session!==x.session||e.at!==x.at||
     (choose(e.pair,'literal')===expected)!==x.base||(choose(e.pair,'instant')===expected)!==x.proposal)throw Error()
   }catch{
    if(j.attempts>=j.budget)invalidate(s,j,'exhausted')
    return j.status==='testing'?'retry':j.status
   }
   x.used=true;j.probes.push(x.id)
   if(j.probes.length===4){
    const p=s.events.filter(e=>j.probes.includes(e.id))
    j.wins=p.filter(e=>!e.base&&e.proposal).length
    j.losses=p.filter(e=>e.base&&!e.proposal).length
    if(!fresh(s,j))invalidate(s,j,'changed evidence')
    else if(j.wins>=2&&!j.losses&&p.every(e=>e.proposal)){
     j.status='accepted';s.method='instant';s.version++
    }else invalidate(s,j,'insufficient gain')
   }else if(j.attempts>=j.budget)invalidate(s,j,'exhausted')
   return j.status
  }),
  revoke:id=>tx('withdraw',s=>{
   const e=s.events.find(x=>x.id===id)
   if(!e)throw Error('unknown')
   e.revoked=true
   for(const j of s.jobs)if(['accepted','queued','testing'].includes(j.status)&&[...j.support,...j.probes].includes(id))invalidate(s,j,'withdrawn')
  }),
  rollback:()=>tx('rollback',s=>{
   for(const j of s.jobs)if(['queued','testing','accepted'].includes(j.status))invalidate(s,j,'rolled back')
  })
 })
}
