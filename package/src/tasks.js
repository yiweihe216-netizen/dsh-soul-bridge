// Only mounted by the trusted bootstrap. No service, tool or prompt access.
import {createHash,verify,KeyObject} from 'node:crypto'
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
 if(!['mount','current','source','receipt','status'].every(k=>typeof h[k]==='function'))throw Error('TASK_HOST_REQUIRED')
 const key=h.issuer
 if(!(key instanceof KeyObject)||key.type!=='public'||key.asymmetricKeyType!=='ed25519')throw Error('TASK_ISSUER')
 db.exec(`CREATE TABLE IF NOT EXISTS g5_epoch(role PRIMARY KEY,n);
 CREATE TRIGGER IF NOT EXISTS g5_core AFTER UPDATE ON bridge_roles WHEN OLD.persona!=NEW.persona OR OLD.agent_preset!=NEW.agent_preset OR OLD.examples!=NEW.examples OR OLD.output_contract!=NEW.output_contract OR OLD.worldbook_json!=NEW.worldbook_json OR OLD.soul_state_json!=NEW.soul_state_json OR OLD.metadata_json!=NEW.metadata_json BEGIN INSERT INTO g5_epoch VALUES(old.role,1) ON CONFLICT(role) DO UPDATE SET n=n+1; END;
 CREATE TRIGGER IF NOT EXISTS g5_delete AFTER DELETE ON bridge_roles BEGIN INSERT INTO g5_epoch VALUES(old.role,1) ON CONFLICT(role) DO UPDATE SET n=n+1; END;
 CREATE TABLE IF NOT EXISTS g5_used(ref TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS g5_meter(day INTEGER PRIMARY KEY,jobs INTEGER,charges INTEGER,last INTEGER);
 CREATE TABLE IF NOT EXISTS g5_jobs(scope TEXT,id TEXT,src TEXT,expires INTEGER,status TEXT,output TEXT,basis TEXT,PRIMARY KEY(scope,id));
 CREATE TABLE IF NOT EXISTS g5_log(seq INTEGER PRIMARY KEY,scope TEXT,id TEXT,event TEXT,digest TEXT);`)
 let live=true
 function scope(){
  const {principal,cwd,preset,chatKey,incarnation,grant,until,topic,purpose}=h.current()
  if(!live||stopped()||grant!=='audit-local'||![principal,preset,incarnation].every(id)||
    ![cwd,chatKey].every(x=>typeof x==='string'&&x.trim()===x&&x)||!Number.isSafeInteger(until)||Date.now()>=until)throw Error()
  const r=roles.get(preset)
  if(!id(topic)||!['syndication','observer'].includes(purpose)||!r||r.agentPreset!==preset)throw Error()
  return hash([principal,cwd,preset,chatKey,incarnation,topic,purpose,get("SELECT n FROM g5_epoch WHERE role=?",preset)?.n??0,r.created])
 }
 const get=(q,...args)=>db.prepare(q).get(...args)
 const run=(q,...args)=>db.prepare(q).run(...args)
 function call(action,name){
  if(!live||stopped()||arguments.length!==2||!id(name)||!['queue','cancel','tick','read','learn','challenge','propose'].includes(action)||db.isTransaction)return null
  const start=performance.now()
  try{
   db.exec('BEGIN IMMEDIATE')
   const now=Date.now(),day=Math.floor(now/86400000)
   if(now<(get('SELECT max(last) n FROM g5_meter').n??0))throw Error()
   run('INSERT INTO g5_meter VALUES(?,0,0,?) ON CONFLICT(day) DO UPDATE SET last=excluded.last',day,now)
   const s=scope(),j=get('SELECT * FROM g5_jobs WHERE scope=? AND id=?',s,name)
   const log=(event,digest='')=>run('INSERT INTO g5_log(scope,id,event,digest) VALUES(?,?,?,?)',s,name,event,digest)
   function source(key){
    const v=h.source(key)
    if(!v||!id(v.version)||!Array.isArray(v.rows)||v.rows.length>128)throw Error()
    return {rows:v.rows,src:hash([v.version,v.rows])}
   }
   function challenge(job){
    return hash(['G5',s,job.id,job.src,job.expires,job.output])
   }
   function feedback(job){
    const r=h.receipt(job.id)
    if(!r||!id(r.ref)||r.reason!=='duplicate-origin'||r.digest!==challenge(job)||
      !Number.isSafeInteger(r.version)||r.version<1||!Number.isSafeInteger(r.issued)||!Number.isSafeInteger(r.until)||
      r.issued<job.expires-30000||r.issued>now||r.until<=Date.now()||r.until-r.issued>86400000)throw Error()
    if(r.corrected!==hash(audit(source(job.id).rows,true)))throw Error()
    const msg=JSON.stringify([r.ref,r.version,r.digest,r.reason,r.issued,r.until,r.corrected])
    if(!verify(null,Buffer.from(msg),key,Buffer.from(r.signature,'base64')))throw Error()
    const status=h.status(r.ref)
    if(status?.version!==r.version||status.state!=='valid'||status.digest!==r.digest)throw Error()
    return {ref:r.ref,stamp:hash(msg)}
   }
   function basis(){
    if(h.current().purpose!=='syndication')return ''
    const rows=db.prepare("SELECT * FROM g5_jobs WHERE scope=? AND status='lesson' ORDER BY id LIMIT 2").all(s)
    if(rows.length<2)return ''
    try{
     const refs=rows.map(x=>{
      if(source(x.id).src!==x.src)throw Error()
      const ref=feedback(x)
      if(get("SELECT digest FROM g5_log WHERE scope=? AND id=? AND event='receipt'",s,x.id)?.digest!==hash(ref))throw Error()
      return ref.ref
     })
     if(refs[0]!==refs[1]&&rows[0].src!==rows[1].src)return hash([rows.map(x=>x.src),refs])
    }catch{}
    for(const x of rows)run("UPDATE g5_jobs SET status='retired' WHERE scope=? AND id=?",s,x.id)
    log('lesson-invalid');return ''
   }
   function task(){
    if(action==='propose'){
     const x=source(name)
     if(j||h.current().purpose!=='syndication'||hash(audit(x.rows,false))===hash(audit(x.rows,true)))return null
     return {goal:'verify-independent-origins',target:name,source:x.src,acceptance:'external-review',cost:1}
    }
    if(action==='queue'){
     if(j||get('SELECT jobs FROM g5_meter WHERE day=?',day).jobs>=32)return null
     run("INSERT INTO g5_jobs VALUES(?,?,?,?,'queued',NULL,NULL)",s,name,source(name).src,Date.now()+30000)
     run('UPDATE g5_meter SET jobs=jobs+1 WHERE day=?',day);log('queued');return true
    }
    if(!j)return null
    const state=x=>{run('UPDATE g5_jobs SET status=? WHERE scope=? AND id=?',x,s,name);log(x)}
    if(action==='cancel'&&j.status==='queued'){state('cancelled');return true}
    if(action==='tick'){
     if(j.status!=='queued')return null
     if(Date.now()>=j.expires){state('expired');return null}
     if(get('SELECT charges FROM g5_meter WHERE day=?',day).charges>=24){state('budget');return null}
     run('UPDATE g5_meter SET charges=charges+1 WHERE day=?',day);log('charge')
     try{
      const x=source(name)
      if(x.src!==j.src)throw Error()
      const b=basis(),out=audit(x.rows,!!b)
      if(Date.now()>=j.expires||performance.now()-start>250)throw Error()
      run("UPDATE g5_jobs SET status='done',output=?,basis=? WHERE scope=? AND id=?",JSON.stringify(out),b,s,name)
      log(b?'by-origin':'by-label',hash(out));return true
     }catch{state('failed');return null}
    }
    if(j.status!=='done')return null
    if(source(name).src!==j.src){state('stale');return null}
    if(j.basis&&basis()!==j.basis){state('stale');return null}
    if(action==='challenge'&&!j.basis)return challenge(j)
    if(action==='learn'&&!j.basis){
     if(h.current().purpose!=='syndication'||hash(audit(source(name).rows,true))===hash(JSON.parse(j.output)))return null
     const ref=feedback(j);run('INSERT INTO g5_used VALUES(?)',ref.ref);log('receipt',hash(ref));state('lesson');return true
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
