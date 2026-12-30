// Only mounted by the trusted bootstrap. No service, tool or prompt access.
import {createHash} from 'node:crypto'
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x)
function audit(rows,origin){
 const groups=new Map()
 if(!Array.isArray(rows)||!rows.length||rows.length>128)throw Error()
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==4||!row.every(id))throw Error()
  const [key,source,value,parent]=row
  if(!['yes','no'].includes(value))throw Error()
  const g=groups.get(key)??{sources:new Set(),votes:new Set()}
  g.sources.add(origin?parent:source);g.votes.add(value);groups.set(key,g)
 }
 return Object.fromEntries([...groups].map(([k,g])=>[k,g.votes.size>1?'conflict':g.sources.size<2?'unconfirmed':g.votes.has('yes')?'supported':'refuted']))
}
export function mountTasks(db,roles,h,stopped){
 if(!['mount','current','source','receipt'].every(k=>typeof h[k]==='function'))throw Error('TASK_HOST_REQUIRED')
 db.exec(`CREATE TABLE IF NOT EXISTS g4_jobs(scope TEXT,id TEXT,src TEXT,expires INTEGER,status TEXT,output TEXT,basis TEXT,PRIMARY KEY(scope,id));
 CREATE TABLE IF NOT EXISTS g4_log(seq INTEGER PRIMARY KEY,scope TEXT,id TEXT,event TEXT,digest TEXT);`)
 let live=true
 function scope(){
  const {principal,cwd,preset,chatKey,incarnation,grant,until}=h.current()
  if(!live||stopped()||grant!=='audit-local'||![principal,preset,incarnation].every(id)||
    ![cwd,chatKey].every(x=>typeof x==='string'&&x.trim()===x&&x)||!Number.isSafeInteger(until)||Date.now()>=until)throw Error()
  const r=roles.get(preset)
  if(!r||r.agentPreset!==preset)throw Error()
  return hash([principal,cwd,preset,chatKey,incarnation,r.revision,r.created])
 }
 const get=(q,...args)=>db.prepare(q).get(...args)
 const run=(q,...args)=>db.prepare(q).run(...args)
 function call(action,name){
  if(!live||stopped()||arguments.length!==2||!id(name)||!['queue','cancel','tick','read','learn'].includes(action)||db.isTransaction)return null
  const start=performance.now()
  try{
   db.exec('BEGIN IMMEDIATE')
   const s=scope(),j=get('SELECT * FROM g4_jobs WHERE scope=? AND id=?',s,name)
   const log=(event,digest='')=>run('INSERT INTO g4_log(scope,id,event,digest) VALUES(?,?,?,?)',s,name,event,digest)
   function source(key){
    const v=h.source(key)
    if(!v||!id(v.version)||!Array.isArray(v.rows)||v.rows.length>128)throw Error()
    return {rows:v.rows,src:hash([v.version,v.rows])}
   }
   function feedback(job){
    const r=h.receipt(job.id)
    if(!r||r.reason!=='duplicate-origin'||!id(r.ref)||r.digest!==hash([job.id,job.src,JSON.parse(job.output)]))throw Error()
    return r.ref
   }
   function basis(){
    const rows=db.prepare("SELECT * FROM g4_jobs WHERE scope=? AND status='lesson' ORDER BY id LIMIT 2").all(s)
    if(rows.length<2)return ''
    try{
     const refs=rows.map(x=>{
      if(source(x.id).src!==x.src)throw Error()
      const ref=feedback(x)
      if(get("SELECT digest FROM g4_log WHERE scope=? AND id=? AND event='receipt'",s,x.id)?.digest!==hash(ref))throw Error()
      return ref
     })
     if(refs[0]!==refs[1]&&rows[0].src!==rows[1].src)return hash([rows.map(x=>x.src),refs])
    }catch{}
    for(const x of rows)run("UPDATE g4_jobs SET status='retired' WHERE scope=? AND id=?",s,x.id)
    log('lesson-invalid');return ''
   }
   function task(){
    if(action==='queue'){
     if(j||get('SELECT count(*) n FROM g4_jobs').n>=32)return null
     run("INSERT INTO g4_jobs VALUES(?,?,?,?,'queued',NULL,NULL)",s,name,source(name).src,Date.now()+30000)
     log('queued');return true
    }
    if(!j)return null
    const state=x=>{run('UPDATE g4_jobs SET status=? WHERE scope=? AND id=?',x,s,name);log(x)}
    if(action==='cancel'&&j.status==='queued'){state('cancelled');return true}
    if(action==='tick'){
     if(j.status!=='queued')return null
     if(Date.now()>=j.expires){state('expired');return null}
     if(get("SELECT count(*) n FROM g4_log WHERE event='charge'").n>=24){state('budget');return null}
     log('charge')
     try{
      const x=source(name)
      if(x.src!==j.src)throw Error()
      const b=basis(),out=audit(x.rows,!!b)
      if(Date.now()>=j.expires||performance.now()-start>250)throw Error()
      run("UPDATE g4_jobs SET status='done',output=?,basis=? WHERE scope=? AND id=?",JSON.stringify(out),b,s,name)
      log(b?'by-origin':'by-label',hash(out));return true
     }catch{state('failed');return null}
    }
    if(j.status!=='done')return null
    if(source(name).src!==j.src){state('stale');return null}
    if(j.basis&&basis()!==j.basis){state('stale');return null}
    if(action==='learn'&&!j.basis){
     const ref=feedback(j);log('receipt',hash(ref));state('lesson');return true
    }
    return action==='read'?JSON.parse(j.output):null
   }
   const result=task()
   if(scope()!==s||performance.now()-start>500)throw Error()
   db.exec('COMMIT');return result
  }catch{if(db.isTransaction)db.exec('ROLLBACK');return null}
 }
 let detach
 try{detach=h.mount(call);if(typeof detach!=='function')throw Error()}catch{live=false;throw Error('TASK_MOUNT_FAILED')}
 return ()=>{live=false;try{detach()}catch{}}
}
