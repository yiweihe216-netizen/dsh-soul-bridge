import {verify,createHash} from 'node:crypto'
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
export function dispatch(db,h,key,scope){
 db.exec('CREATE TABLE IF NOT EXISTS dispatch13(s PRIMARY KEY,n,proof,rule)')
 const read=s=>db.prepare('SELECT * FROM dispatch13 WHERE s=?').get(s)
 function permit(s,op){
  const a=h.dispatch13(s,op)
  requireOK(a.enabled===true&&Number.isSafeInteger(a.until)&&a.until>Date.now()&&a.until<=Date.now()+86400000)
  const msg=JSON.stringify(['dispatch13',s,op,a.until,a.events,a.validation,a.jobs,a.domain])
  requireOK(msg.length<16000&&verify(null,Buffer.from(msg),key,Buffer.from(a.signature,'base64')))
  requireOK(['desk','maintenance'].includes(a.domain))
  return {a,msg,proof:createHash('sha256').update(JSON.stringify([s,a.until,a.events,a.validation])).digest('hex')}
 }
 return function port(op){
  if(!db.isOpen||db.isTransaction||arguments.length!==1||!['train','plan'].includes(op))return null
  let s
  try{
   db.exec('BEGIN IMMEDIATE')
   const start=performance.now()
   s=scope()
   const {a,msg,proof}=permit(s,op),row=read(s)
   const now=Date.now(),day=Math.floor(now/86400000),cost=op==='train'?3:1
   requireOK(now>=(db.prepare('SELECT max(last) n FROM g6_meter').get().n??0))
   db.prepare('INSERT INTO g6_meter VALUES(?,0,0,?) ON CONFLICT(day) DO UPDATE SET last=excluded.last').run(day,now)
   requireOK(db.prepare('UPDATE g6_meter SET charges=charges+?,jobs=jobs+1 WHERE day=? AND charges+?<=24 AND jobs<32').run(cost,day,cost).changes)
   let out
   if(op==='train'){
    requireOK(!(row?.proof===proof&&!row.rule)&&(row?.n??0)+3<=12&&a.domain==='desk')
    const e=a.events,v=a.validation
    requireOK(e.length===2&&v.length===3&&new Set([...e,...v].map(x=>JSON.stringify(x[0]))).size===5)
    const rules=[null,'deadline','weighted'].filter(r=>e.every(([j,y])=>eq(order(j,r),y)))
    const rule=rules.length===1?rules[0]:null
    const wins=v.filter(([j,y])=>!eq(order(j,null),y)).length
    const pass=!!rule&&wins>=2&&v.every(([j,y])=>eq(order(j,rule),y))
    db.prepare('INSERT OR REPLACE INTO dispatch13 VALUES(?,?,?,?)').run(s,(row?.n??0)+3,proof,pass?rule:null)
    out={pass,wins:pass?wins:0,rule:pass?rule:null}
   }else{
    if(row?.rule&&proof!==row.proof)db.prepare('UPDATE dispatch13 SET rule=NULL WHERE s=?').run(s)
    out=order(a.jobs,row?.proof===proof?row.rule:null)
   }
   requireOK(msg===permit(s,op).msg&&scope()===s&&performance.now()-start<250)
   db.exec('COMMIT');return out
  }catch{
   if(db.isTransaction)db.exec('ROLLBACK')
   if(s)try{db.prepare('UPDATE dispatch13 SET rule=NULL WHERE s=?').run(s)}catch{}
   return null
  }
 }
}
