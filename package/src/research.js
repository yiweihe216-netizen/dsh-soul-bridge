import {verify,createHash,randomUUID} from 'node:crypto'
import {mkdirSync,lstatSync,writeFileSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
function requireTrue(ok){if(!ok)throw Error('rejected')}
function signed(key,data,sig){
 requireTrue(key?.type==='public'&&key.asymmetricKeyType==='ed25519'&&verify(null,Buffer.from(JSON.stringify(data)),key,Buffer.from(sig,'base64')))
}
const catalogs={
 nodejs:['https://nodejs.org/docs/latest-v24.x/api/buffer.html','MIT'],
 python:['https://docs.python.org/3/library/statistics.html','PSF-2']
}
function audit(key,s,id,a){
 requireTrue(a.status==='current'&&a.write===true&&a.id===id&&Number.isSafeInteger(a.until)&&a.until>Date.now()&&a.until-Date.now()<=3600000)
 requireTrue(Array.isArray(a.docs)&&a.docs.length>0&&a.docs.length<=8)
 const ids=new Set(),origins=new Set()
 for(const d of a.docs){
  const [url,license]=catalogs[d.origin]??[]
  requireTrue(url&&url===d.url&&license===d.license&&/^[a-z0-9]{1,12}$/.test(d.id)&&!ids.has(d.id))
  requireTrue(Number.isSafeInteger(d.version)&&d.version>0&&/^\d{4}-\d\d-\d\d$/.test(d.accessed)&&Date.parse(d.accessed)<=Date.now()&&new Date(d.accessed).toISOString().startsWith(d.accessed))
  for(const v of [d.body,d.locator])requireTrue(typeof v==='string'&&v.trim()&&v.length<=600)
  ids.add(d.id);origins.add(d.origin)
 }
 const pack=['sources9',s,id,a.domain,a.until,a.write,a.status,a.docs]
 signed(key,pack,a.signature)
 return {hash:digest(pack),ids,independent:origins.size}
}
const contracts={bytes:['text','utf8'],units:['text','js16'],median:['stats','nonemptyNumbers'],lower:['stats','orderedIntegers']}
function checkClaim(raw,a,review){
 requireTrue(typeof raw==='string'&&raw.length<512&&!raw.includes('\\')&&raw.split(':').length===7)
 const p=JSON.parse(raw)
 requireTrue(Object.keys(p).sort().join()==='claim,condition,confidence,counter,evidence,id'&&Object.values(p).every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{0,64}$/.test(x)))
 requireTrue(p.id===a.id&&p.confidence==='high'&&review.ids.has(p.evidence)&&(!p.counter||p.counter!==p.evidence&&review.ids.has(p.counter)))
 requireTrue(Object.hasOwn(contracts,p.claim)&&contracts[p.claim][0]===a.domain&&contracts[p.claim][1]===p.condition)
 return p
}
function apply(p,x){
 if(p.claim==='bytes'||p.claim==='units'){
  requireTrue(typeof x==='string'&&x.length<=4096&&x.isWellFormed())
  return p.claim==='bytes'?Buffer.byteLength(x,'utf8'):x.length
 }
 requireTrue(Array.isArray(x)&&x.length&&x.length<=128&&x.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=1e9))
 const sorted=x.toSorted((a,b)=>a-b),i=(x.length-1)/2
 return p.claim==='lower'?sorted[Math.floor(i)]:(sorted[Math.floor(i)]+sorted[Math.ceil(i)])/2
}
// One private temporary directory per operation. Journal only opaque names, never user paths.
export function research(db,h,key,scope,layer){
 const reviewer=h.reviewer
 requireTrue(layer&&reviewer?.asymmetricKeyType==='ed25519'&&!reviewer.equals(key))
 db.exec('CREATE TABLE IF NOT EXISTS vault9(token PRIMARY KEY);CREATE TABLE IF NOT EXISTS used9(s,id,PRIMARY KEY(s,id))')
 const root=tmpdir()
 function clean(token){
  requireTrue(/^[0-9a-f-]{36}$/.test(token))
  const dir=join(root,'study9-'+token)
  const st=lstatSync(dir,{throwIfNoEntry:false})
  if(st){
   requireTrue(st.isDirectory()&&st.uid===process.getuid()&&(st.mode&0o077)===0)
   try{unlinkSync(join(dir,'candidate.md'))}catch(e){if(e.code!=='ENOENT')throw e}
   rmdirSync(dir)
  }
  db.prepare('DELETE FROM vault9 WHERE token=?').run(token)
 }
 for(const {token} of db.prepare('SELECT token FROM vault9').all())clean(token)
 function port(id,raw){
  if(!db.isOpen||db.isTransaction||arguments.length!==2||typeof id!=='string'||!/^[a-z0-9]{1,32}$/.test(id))return null
  const token=randomUUID(),start=performance.now()
  try{
   const s=scope()
   const validate=()=>{
    requireTrue(scope()===s&&layer.choose(s,id).action==='coverage')
    const a=h.sources9(s,id),review=audit(key,s,id,a),p=checkClaim(raw,a,review)
    const b=h.review9(s,id)
    requireTrue(b.enabled===true&&b.budget===1&&b.hash===review.hash&&b.proposal===digest(p))
    signed(reviewer,['use9',s,id,b.hash,b.proposal,b.budget,b.inputs],b.signature)
    requireTrue(Array.isArray(b.inputs)&&b.inputs.length>0&&b.inputs.length<=32)
    return {a,review,p,b}
   }
   const {a,review,p,b}=validate()
   requireTrue(db.prepare("SELECT 1 FROM g6_log WHERE scope=? AND id=? AND event='coverage' AND digest=?").get(s,id,digest([id])))
   db.prepare('INSERT INTO vault9 VALUES(?)').run(token)
   db.exec('BEGIN IMMEDIATE')
   const now=Date.now(),day=Math.floor(now/86400000)
   requireTrue(now>=db.prepare('SELECT max(last) n FROM g6_meter').get().n)
   requireTrue(db.prepare('UPDATE g6_meter SET charges=charges+1,jobs=jobs+1,last=? WHERE day=? AND jobs<32 AND charges<24').run(now,day).changes)
   db.prepare('INSERT INTO used9 VALUES(?,?)').run(s,id)
   const dir=join(root,'study9-'+token),file=join(dir,'candidate.md')
   mkdirSync(dir,{mode:0o700})
   // No raw body, embedding or instructions in Markdown.
   const note=['# Candidate '+id,'    '+JSON.stringify(p),'    '+review.hash,'    until '+a.until,...a.docs.map(d=>'    '+JSON.stringify([d.id,d.url,d.locator,d.accessed,d.version,d.license,digest(d.body)]))].join('\n')
   writeFileSync(file,note,{mode:0o600,flag:'wx'})
   requireTrue(readFileSync(file,'utf8')===note)
   const rows=b.inputs.map(x=>apply(p,x))
   const end=validate()
   requireTrue(end.review.hash===review.hash&&end.b.signature===b.signature&&scope()===s&&Date.now()<a.until&&performance.now()-start<500)
   db.prepare("INSERT INTO g6_log(scope,id,event,digest) VALUES(?,?,'use9',?)").run(s,id,digest([review.hash,p,rows]))
   clean(token);db.exec('COMMIT')
   return {rows,independent:review.independent,noteHash:digest(note)}
  }catch{
   if(db.isTransaction)db.exec('ROLLBACK')
   try{if(db.prepare('SELECT 1 FROM vault9 WHERE token=?').get(token))clean(token)}catch{}
   return null
  }
 }
 return port
}
