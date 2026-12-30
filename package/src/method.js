import {randomUUID,verify,createHash} from 'node:crypto'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x)
export function method(db,h,key,layer){
 const reviewer=h.methodReviewer
 if(!layer||reviewer?.type!=='public'||reviewer.asymmetricKeyType!=='ed25519'||reviewer.equals(key))throw Error('reviewer required')
 db.exec('CREATE TABLE IF NOT EXISTS method16(s PRIMARY KEY,g,proof,rule)')
 function cert(s){
  const nonce=randomUUID()
  const {signature,...a}=JSON.parse(JSON.stringify(h.cert16(s,nonce)))
  const msg=JSON.stringify(['M16',s,nonce,a])
  if(msg.length>4096||!verify(null,Buffer.from(msg),reviewer,Buffer.from(signature,'base64'))||!Number.isSafeInteger(a.g)||a.g<1||!Number.isSafeInteger(a.until)||a.until<=Date.now()||a.until>Date.now()+86400000)throw Error('certificate')
  return a
 }
 return function apply(s,p,input,out){
  if(!['coverage','links'].includes(p.action))return out
  const a=cert(s),v=layer.view(s)
  const row=db.prepare('SELECT * FROM method16 WHERE s=?').get(s)
  if(row&&a.g<row.g)throw Error('stale')
  const proof=hash([a.catalog,a.examples,a.until])
  const e=a.examples,r=h.proposal16(s)
  let rule=null
  if(a.active===true&&v.method&&id(a.catalog)&&Array.isArray(e)&&e.length===2&&
   e.every(x=>id(x.event)&&id(x.origin)&&id(x.observer)&&v.refs.includes(x.event)&&layer.verified(s).includes(x.event)&&id(x.left)&&id(x.right)&&x.left!==x.right&&x.left.toLowerCase()===x.right.toLowerCase()&&typeof x.same==='boolean')&&
   ['origin','event','observer'].every(k=>e[0][k]!==e[1][k])&&e[0].left.toLowerCase()!==e[1].left.toLowerCase()&&e[0].same===e[1].same){
   const expected=e[0].same?'fold':'exact'
   if(row?.g===a.g&&row.proof===proof)rule=row.rule
   else if((!row||a.g>row.g)&&r&&Object.keys(r).sort().join()==='id,method,refs'&&r.id===a.catalog&&r.method===expected&&hash(r.refs)===hash(e.map(x=>x.event)))rule=expected
  }
  if(!row||a.g>row.g||row.rule!==rule)db.prepare('INSERT OR REPLACE INTO method16 VALUES(?,?,?,?)').run(s,a.g,proof,rule)
  if(hash(cert(s))!==hash(a)||Date.now()>=a.until)throw Error('changed')
  if(rule!=='fold')return out
  const fold=x=>x.replace(/[A-Z]/g,c=>c.toLowerCase())
  const known=new Set((p.action==='coverage'?input.notes:input.nodes).map(fold))
  return out.filter(x=>!known.has(fold(p.action==='coverage'?x:x[1])))
 }
}
