import {verify,createHash,randomUUID} from 'node:crypto'
import {parsePlans,calculate,price} from './plans.js'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const cost=price('coverage'),day=86400000
const ok=x=>{if(!x)throw Error('denied')}
export function schedule(db,h,key,scope){
 const run=(sql,...p)=>db.prepare(sql).run(...p)
 const get=(sql,...p)=>db.prepare(sql).get(...p)
 db.exec(`CREATE TABLE IF NOT EXISTS q10(id TEXT PRIMARY KEY,s,role,proof,priority,due,until,limitN,n DEFAULT 0,state DEFAULT 'ready',token,lease DEFAULT 0,out);
 CREATE INDEX IF NOT EXISTS q10_active ON q10(state,due);
 CREATE TABLE IF NOT EXISTS fair10(role PRIMARY KEY,t);
 CREATE TABLE IF NOT EXISTS serial10(k INTEGER PRIMARY KEY CHECK(k=1),n);
 INSERT OR IGNORE INTO serial10 VALUES(1,0);`)
 let closed=false,timer,remaining=0
 function tx(f){
  if(closed||!db.isOpen||db.isTransaction)return null
  try{db.exec('BEGIN IMMEDIATE');const v=f();db.exec('COMMIT');return v}
  catch{if(db.isTransaction)db.exec('ROLLBACK');return null}
 }
 function auth(id,s,proof){
  const a=h.plan10(id,s)
  ok(a?.enabled===true&&a.context&&scope(a.context)===s&&a.context.purpose==='observer')
  const {resource,due,until,priority,budget,data}=a
  ok([due,until,priority,budget].every(Number.isSafeInteger)&&due<until&&until>Date.now()&&until<=Date.now()+7*day&&priority>=0&&priority<=9&&[cost,2*cost].includes(budget))
  ok(Array.isArray(data.topics)&&Array.isArray(data.notes)&&data.topics.length<=128&&data.notes.length<=128)
  const msg=JSON.stringify(['local10',s,id,'coverage',resource,due,until,priority,budget,data])
  ok(msg.length<=32768&&verify(null,Buffer.from(msg),key,Buffer.from(a.signature,'base64')))
  const digest=hash(msg)
  ok(!proof||proof===digest)
  return {digest,resource,due,until,priority,budget,data}
 }
 function enqueue(raw){
  return tx(()=>{
   const ps=parsePlans(raw),p=ps[0],ctx=h.current(),s=scope(ctx)
   ok(ps.length===1&&p.action==='coverage'&&p.resource&&ctx.purpose==='observer')
   const a=auth(p.id,s)
   ok(a.resource===p.resource&&get("SELECT count(*) n FROM q10 WHERE state IN ('ready','held')").n<64)
   run('INSERT INTO g6_plans VALUES(?,?)',s,p.id)
   run('INSERT INTO q10(id,s,role,proof,priority,due,until,limitN) VALUES(?,?,?,?,?,?,?,?)',p.id,s,hash(ctx.preset),a.digest,a.priority,a.due,a.until,a.budget/cost)
   return true
  })
 }
 function finish(j,state){
  run('UPDATE q10 SET state=?,token=NULL,out=NULL WHERE id=?',state,j.id)
 }
 function claim(){
  const now=Date.now(),d=Math.floor(now/day)
  ok(now>=(get('SELECT max(last) t FROM g6_meter').t??0))
  run("UPDATE q10 SET state='expired',token=NULL WHERE state IN ('ready','held') AND until<=?",now)
  run("UPDATE q10 SET state=CASE WHEN n>=limitN THEN 'failed' ELSE 'ready' END,token=NULL WHERE state='held' AND lease<=?",now)
  const j=get("SELECT q.* FROM q10 q LEFT JOIN fair10 f ON q.role=f.role WHERE state='ready' AND due<=? ORDER BY coalesce(f.t,0),priority DESC,due,q.rowid LIMIT 1",now)
  if(!j)return null
  try{auth(j.id,j.s,j.proof)}catch{finish(j,'denied');return null}
  run('INSERT INTO g6_meter VALUES(?,0,0,?) ON CONFLICT(day) DO UPDATE SET last=excluded.last',d,now)
  if(!run('UPDATE g6_meter SET charges=charges+?,jobs=jobs+1 WHERE day=? AND jobs<32 AND charges+?<=24',cost,d,cost).changes){finish(j,'budget');return null}
  run('UPDATE serial10 SET n=n+1')
  run('INSERT OR REPLACE INTO fair10 SELECT ?,n FROM serial10',j.role)
  run("INSERT INTO g6_log(scope,id,event,digest) VALUES(?,?,'attempt10',?)",j.s,j.id,j.proof)
  j.token=randomUUID()
  run("UPDATE q10 SET state='held',token=?,lease=?,n=n+1 WHERE id=?",j.token,now+400,j.id)
  return j
 }
 function pulse(j){
  ok(h.background10===true)
  const now=Date.now()
  ok(run("UPDATE q10 SET lease=? WHERE id=? AND token=? AND state='held' AND lease>? AND until>?",now+400,j.id,j.token,now,now).changes)
  try{return auth(j.id,j.s,j.proof)}catch{finish(j,"revoked");return null}
 }
 function execute(j){
  const start=performance.now()
  const a=tx(()=>pulse(j))
  if(!a)return
  let out
  try{
   out=calculate({action:'coverage'},a.data)
   const expected=[]
   for(const t of a.data.topics)if(a.data.notes.indexOf(t)<0&&expected.indexOf(t)<0)expected.push(t)
   ok(hash(expected)===hash(out))
  }catch{out=null}
  tx(()=>{
   if(!pulse(j))return
   ok(Date.now()>=get('SELECT max(last) t FROM g6_meter').t)
   if(!out||performance.now()-start>=250){finish(j,'failed');return}
   ok(run("UPDATE q10 SET state='done',out=?,token=NULL WHERE id=? AND token=? AND lease>? AND until>?",JSON.stringify(out),j.id,j.token,Date.now(),Date.now()).changes)
   run("INSERT INTO g6_log(scope,id,event,digest) VALUES(?,?,'coverage10',?)",j.s,j.id,hash(out))
  })
 }
 function start(){
  if(closed||timer||h.background10!==true)return false
  remaining=120
  timer=setInterval(()=>{
   if(h.background10!==true){clearInterval(timer);timer=null;return}
   if(--remaining===0){clearInterval(timer);timer=null}
   const j=tx(claim)
   if(j)setImmediate(()=>execute(j))
  },25)
  return true
 }
 function inspect(id,cancel=false){
  return tx(()=>{
   const s=scope(),j=get('SELECT * FROM q10 WHERE s=? AND id=?',s,id)
   ok(j)
   if(cancel){finish(j,'cancelled');return true}
   if(j.state!=='done')return {state:j.state,attempts:j.n}
   try{auth(id,s,j.proof)}catch{finish(j,"revoked");return null}
   ok(Date.now()>=get('SELECT max(last) t FROM g6_meter').t)
   const rows=JSON.parse(j.out)
   ok(get("SELECT 1 FROM g6_log WHERE scope=? AND id=? AND event='coverage10' AND digest=?",s,id,hash(rows)))
   return {state:j.state,attempts:j.n,rows}
  })
 }
 return {port:Object.freeze({enqueue,start,read:id=>inspect(id),cancel:id=>inspect(id,true)}),
  close(){closed=true;clearInterval(timer)}}
}
