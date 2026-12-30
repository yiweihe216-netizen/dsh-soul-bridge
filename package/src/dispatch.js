import {randomUUID,verify,createHash} from 'node:crypto'
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const requireOK=x=>{if(!x)throw Error('invalid')}
function order(j,rule){
 requireOK(Array.isArray(j)&&j.length>0&&j.length<=6&&j.every(r=>Array.isArray(r)&&r.length===4&&r.every(v=>Number.isSafeInteger(v)&&v>0&&v<=1000)))
 const ids=j.map((_,i)=>i)
 if(!rule)return ids
 if(rule==='deadline')return ids.sort((a,b)=>j[a][3]-j[b][3])
 let best=-1,result
 function visit(rest,p,t,v){
  if(!rest.length&&v>best){best=v;result=p}
  for(const i of rest){
   const [impact,urgency,d,due]=j[i]
   visit(rest.filter(k=>k!==i),p.concat(i),t+d,v+(t+d<=due?impact*urgency:0))
  }
 }
 visit(ids,[],0,0)
 return result
}
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x)
export function dispatch(db,h,key,scope){
 db.exec(`CREATE TABLE IF NOT EXISTS grant14(k PRIMARY KEY,s,g,n,proof,rule,expires);
 CREATE TABLE IF NOT EXISTS high14(k PRIMARY KEY,g);
 CREATE TABLE IF NOT EXISTS spent14(k,token,PRIMARY KEY(k,token))`)
 const get=(q,...args)=>db.prepare(q).get(...args)
 const run=(q,...args)=>db.prepare(q).run(...args)
 function permit(s,op){
  const challenge=randomUUID()
  const a=JSON.parse(JSON.stringify(h.dispatch14(s,op,challenge)))
  const {signature,...body}=a
  const msg=JSON.stringify(['G14',s,op,challenge,body])
  requireOK(msg.length<=16000&&verify(null,Buffer.from(msg),key,Buffer.from(signature,'base64')))
  requireOK(Number.isSafeInteger(a.g)&&a.g>0&&Number.isSafeInteger(a.until)&&a.until>Date.now()&&a.until-Date.now()<=86400000)
  return body
 }
 return function port(op){
  if(!db.isOpen||db.isTransaction||arguments.length!==1||!['train','plan','revoke'].includes(op))return null
  try{
   db.exec('BEGIN IMMEDIATE')
   const start=performance.now(),ctx=h.current(),s=scope(ctx)
   const k=hash([ctx.principal,ctx.cwd,ctx.preset,ctx.chatKey])
   const a=permit(s,op),row=get('SELECT * FROM grant14 WHERE k=?',k)
   const now=Date.now(),g=a.g,n=row?.n??0
   requireOK(g>=(get('SELECT g FROM high14 WHERE k=?',k)?.g??0))
   run('INSERT OR REPLACE INTO high14 VALUES(?,?)',k,g)
   run('UPDATE grant14 SET rule=NULL,expires=0 WHERE k=? AND g<?',k,g)
   run('SAVEPOINT work14')
   function commit(result){
    requireOK(eq(a,permit(s,op))&&scope()===s&&Date.now()<a.until&&performance.now()-start<250)
    db.exec('COMMIT');return result
   }
   if(a.state==='revoked'||a.state==='conflict'){
    run('INSERT OR REPLACE INTO grant14 VALUES(?,?,?,?,NULL,NULL,0)',k,s,g,n)
    return commit(op==='revoke'?true:null)
   }
   requireOK(op!=='revoke'&&a.state==='active'&&['desk','maintenance'].includes(a.domain))
   if(row&&g===row.g&&(s!==row.s||row.expires<=now)){
    run('UPDATE grant14 SET rule=NULL,expires=0 WHERE k=?',k)
    return commit(null)
   }
   const day=Math.floor(now/86400000),cost=op==='train'?3:1
   requireOK(now>=(get('SELECT max(last) n FROM g6_meter').n??0))
   run('INSERT INTO g6_meter VALUES(?,0,0,?) ON CONFLICT(day) DO UPDATE SET last=excluded.last',day,now)
   requireOK(run('UPDATE g6_meter SET charges=charges+?,jobs=jobs+1 WHERE day=? AND charges+?<=24 AND jobs<32',cost,day,cost).changes)
   const {events:e,validation:v,refs}=a
   const proof=hash([e,v,refs])
   if(op==='plan'){
    if(!row)return commit(order(a.jobs,null))
    requireOK(g===row.g&&proof===row.proof&&Date.now()<row.expires)
    const out=order(a.jobs,row.rule)
    requireOK(Date.now()<row.expires)
    return commit(out)
   }
   requireOK(g>(row?.g??0)&&n+3<=12&&a.domain==='desk')
   requireOK(e.length===2&&v.length===3&&refs.length===5)
   const ends=[a.until],origins=new Set(),observers=new Set()
   for(const [i,[jobs,y]] of [...e,...v].entries()){
    const r=refs[i]
    requireOK([r.event,r.origin,r.observer].every(id)&&Number.isSafeInteger(r.at)&&Number.isSafeInteger(r.end)&&r.at<=now&&r.end>now)
    ends.push(r.end);origins.add(r.origin);observers.add(r.observer)
    requireOK(eq(y.toSorted((a,b)=>a-b),order(jobs,null)))
    for(const t of [['event',r.event],['rows',jobs.toSorted((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'))]])
     run('INSERT INTO spent14 VALUES(?,?)',k,hash(t))
   }
   requireOK(origins.size===5&&observers.size===5)
    const rules=[null,'deadline','weighted'].filter(r=>e.every(([j,y])=>eq(order(j,r),y)))
    const rule=rules.length===1?rules[0]:null
    const wins=v.filter(([j,y])=>!eq(order(j,null),y)).length
    const pass=!!rule&&wins>=2&&v.every(([j,y])=>eq(order(j,rule),y))
   requireOK(Date.now()<Math.min(...ends))
   run('INSERT OR REPLACE INTO grant14 VALUES(?,?,?,?,?,?,?)',k,s,g,n+3,proof,pass?rule:null,Math.min(...ends))
   return commit({pass,wins:pass?wins:0,rule:pass?rule:null})
  }catch{if(db.isTransaction){
    try{db.exec('ROLLBACK TO work14; COMMIT')}catch{if(db.isTransaction)db.exec('ROLLBACK')}
   }
   return null}
 }
}
