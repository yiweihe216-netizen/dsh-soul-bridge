import {createHash,verify} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const topic='sqlite-null-order',pin='f6b2f29ed4bffd9e593a1dd3ff49f0e886ae46650779d112cadaebf6c8213a0c'
function report([direction,placement,values],rule){
 if(!['ASC','DESC'].includes(direction)||!['FIRST','LAST'].includes(placement)||!Array.isArray(values)||values.length>128||
 !values.every(x=>x===null||Number.isSafeInteger(x)))throw Error()
 const scratch=new DatabaseSync(':memory:')
 try{
  scratch.exec('CREATE TABLE sample(id INTEGER PRIMARY KEY,x INTEGER)')
  const insert=scratch.prepare('INSERT INTO sample VALUES(?,?)')
  values.forEach((x,i)=>insert.run(i,x))
  const natural=direction==='ASC'?rule?.asc:rule?.desc
  const clause=rule&&placement!==natural?' NULLS '+placement:''
  return scratch.prepare('SELECT id FROM sample ORDER BY x '+direction+clause+', id').all().map(x=>x.id)
 }finally{scratch.close()}
}
function derive(material){
 if(hash(material)!==pin)throw Error()
 const [spec,release,contrast]=material
 if(!spec.body.includes('smaller than')||!release.body.includes('NULLS FIRST and NULLS LAST')||!contrast.body.includes('升序把空值排在后面'))throw Error()
 const rule={}
 for(const d of ['ASC','DESC']){
  const test=[d,'LAST',[1,null]]
  const first=report(test,null)[0]===1
  rule[d.toLowerCase()]=first?'FIRST':'LAST'
  if(first!==(d==='ASC')||report(test,rule)[0]!==0||report([d,'FIRST',test[2]],rule)[0]!==1)throw Error()
 }
 return rule
}
function markdown(src,version){
 return ['# SQLite 报表空值顺序','', '候选知识 · 仅限 SQLite 3.30.0 及以上',
 '事实：默认 ASC 空值在前，DESC 空值在后。显式指定 NULLS FIRST 或 NULLS LAST 可改变位置。',
 '实测：SQLite '+version+'，临时内存表，空值与整数排序。',
 '反例：PostgreSQL 17 的默认位置相反，不能跨引擎套用。',
 '推测：未知日期混入队首可能导致处理顺序偏差，未验证用户影响。',
 '观点：可移植报表宜明确空值顺序。',
 '价值判断：清晰表达业务意图优先于简写。','',
 '## 来源 · 2026-12-30 UTC 核对',...src.map(x=>'- '+x.url+' — '+x.locator+' ('+x.form+')\n  '+x.body),
 '','SQLite 文档许可说明 https://www.sqlite.org/copyright.html','PostgreSQL 仅转述 https://www.postgresql.org/about/licence/',''].join('\n')
}
export function study8(db,h,key,scope){
 const vaults=new Map()
 db.exec('CREATE TABLE IF NOT EXISTS g8(scope PRIMARY KEY,ref,proof,rule);CREATE TABLE IF NOT EXISTS g8_seen(ref PRIMARY KEY);CREATE TABLE IF NOT EXISTS g8_gap(s PRIMARY KEY,at)')
 function clear(s){
  const dir=vaults.get(s)
  if(dir){rmSync(dir,{recursive:true,force:true});vaults.delete(s)}
 }
 function check(s){
  const a=h.study(s)
  if(h.current().topic!==topic||a?.topic!==topic||a.local!==true||!Number.isSafeInteger(a.until)||a.until<=Date.now())throw Error()
  return a
 }
 function evidence(s,a){
  const src=h.material(topic)
  if(hash(src)!==pin||!a.valid||a.valid!==true||!Number.isSafeInteger(a.version)||a.version<1||
    !/^[A-Za-z0-9_-]{1,64}$/.test(a.ref)||a.until-Date.now()>86400000)throw Error()
  const msg=JSON.stringify(['G8',s,topic,pin,a.ref,a.version,a.until,a.write===true])
  if(!verify(null,Buffer.from(msg),key,Buffer.from(a.signature,'base64')))throw Error()
  return {proof:hash(msg),src}
 }
 function port(op){
  if(arguments.length!==1||!['gap','learn','run'].includes(op)||!db.isOpen||db.isTransaction)return null
  let s,created=false
  try{
   db.exec('BEGIN IMMEDIATE')
   s=scope()
   const a=check(s),now=Date.now(),day=Math.floor(now/86400000)
   if(now<(db.prepare('SELECT max(last) n FROM g6_meter').get().n??0))throw Error()
   db.prepare('INSERT INTO g6_meter VALUES(?,0,0,?) ON CONFLICT(day) DO UPDATE SET last=excluded.last').run(day,now)
   if(!db.prepare('UPDATE g6_meter SET charges=charges+1,jobs=jobs+1 WHERE day=? AND charges<24 AND jobs<32').run(day).changes)throw Error()
   let row=db.prepare('SELECT * FROM g8 WHERE scope=?').get(s),result
   if(row){
    try{if(evidence(s,a).proof!==row.proof)throw Error()}
    catch{
     db.prepare('DELETE FROM g8 WHERE scope=?').run(s);clear(s)
     db.exec('COMMIT');return null
    }
   }
   if(op==='gap'){
    const [d,p,values]=a.sample
    const order=report(a.sample,null)
    const first=values[order[0]],last=values[order.at(-1)]
    result=!row&&first!==last&&(p==='LAST'?first===null:last===null)?topic:null
    if(result)db.prepare('INSERT OR REPLACE INTO g8_gap VALUES(?,?)').run(s,now)
   }else if(op==='learn'){
    if(!db.prepare('DELETE FROM g8_gap WHERE s=? AND at BETWEEN ? AND ?').run(s,now-300000,now).changes)throw Error()
    if(row||a.write!==true)throw Error()
    const {proof,src}=evidence(s,a)
    const rule=derive(src),version=db.prepare('SELECT sqlite_version() v').get().v
    const [major,minor]=version.split('.').map(Number)
    if(major!==3||minor<30)throw Error()
    db.prepare('INSERT INTO g8_seen VALUES(?)').run(a.ref)
    db.prepare('INSERT INTO g8 VALUES(?,?,?,?)').run(s,a.ref,proof,JSON.stringify(rule))
    clear(s)
    const dir=mkdtempSync(join(tmpdir(),'dsh-study-'))
    vaults.set(s,dir);created=true
    const file=join(dir,'SQLite.md')
    writeFileSync(file,markdown(src,version),{flag:'wx',mode:0o600})
    result={note:readFileSync(file,'utf8'),version}
   }else result=report(a.sample,row?JSON.parse(row.rule):null)
   const end=check(s)
   if((row||op==='learn')&&evidence(s,end).proof!==evidence(s,a).proof)throw Error()
   if(scope()!==s||end.until!==a.until||Date.now()-now>500)throw Error()
   db.exec('COMMIT');return result
  }catch{
   if(db.isTransaction)db.exec('ROLLBACK')
   if(s&&op==='learn'&&created)clear(s)
   return null
  }
 }
 return {port,close(){for(const s of vaults.keys())clear(s)}}
}
