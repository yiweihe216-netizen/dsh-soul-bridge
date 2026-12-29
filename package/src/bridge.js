import {createHash, randomUUID} from 'node:crypto'
import {redact} from './util.js'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export function archive(db,query,session){
  const cwd=session.header?.cwd
  if(!cwd) throw Error('缺少会话工作目录')
  db.exec('CREATE TABLE IF NOT EXISTS bridge_v1(cwd TEXT,k TEXT,sid TEXT,seq INTEGER,role TEXT,body TEXT,batch TEXT,PRIMARY KEY(cwd,k))')
  const count=()=>db.prepare('SELECT count(*) n FROM bridge_v1 WHERE cwd=?').get(cwd).n
  return async (op,arg='',signal)=>{
    if(op==='status')return {total:count(),query:!!query}
    if(op==='find'){
      if(arg.trim().length<2)throw Error('至少两个字符')
      return {untrusted:true,hits:db.prepare('SELECT sid,seq,role,batch,substr(body,max(1,instr(lower(body),lower(?))-120),480) excerpt FROM bridge_v1 WHERE cwd=? AND instr(lower(body),lower(?))>0 ORDER BY rowid DESC LIMIT 6').all(arg,cwd,arg)}
    }
    if(op==='undo')return {removed:db.prepare('DELETE FROM bridge_v1 WHERE cwd=? AND batch=?').run(cwd,arg).changes,total:count()}
    if(!['preview','apply'].includes(op)||!query)throw Error('需要 sessionQuery 及 preview/apply 操作')
    const rows=[],failed=[]
    let skipped=0,bytes=0,sessions=0
    for(const {header:h} of await query.listSessions(signal)){
      signal?.throwIfAborted()
      if(h.cwd!==cwd||h.id===session.id)continue
      let log
      try{log=await query.readSession(h.id)}catch{failed.push(h.id);continue}
      if(log.session.cwd!==cwd||log.session.id!==h.id)throw Error('会话范围已变化')
      sessions++
      for(const e of log.events.slice(log.inheritedEventCount??0)){
        const m=e.type==='user/message'&&e.data.source?.kind==='user'?e.data:e.type==='assistant/message'&&!e.data.interrupted?e.data.message:null
        if(!m)continue
        const raw=m.content.filter(b=>b.type==='text').map(b=>b.text).join('\n').trim()
        if(!raw)continue
        if(raw.length>128000||redact(raw)!==raw||/PRIVATE KEY|密码|api[_ -]?key|access[_ -]?token|cookie\s*[:=]/i.test(raw)){skipped++;continue}
        bytes+=Buffer.byteLength(raw)
        if(bytes>64000000||rows.length>=100000)throw Error('超出单次预览上限，未写入')
        rows.push([hash([h.id,e.seq,m.role,raw]),h.id,e.seq,m.role,raw])
      }
    }
    rows.sort((a,b)=>a[0].localeCompare(b[0]))
    const token=hash([cwd,rows.map(r=>r[0]),failed]).slice(0,20)
    const known=db.prepare('SELECT 1 FROM bridge_v1 WHERE cwd=? AND k=?')
    const report={sessions,failed,skipped,eligible:rows.length,newRows:rows.filter(r=>!known.get(cwd,r[0])).length,token}
    if(op==='preview')return report
    if(token!==arg||failed.length)throw Error('预览已变化或部分读取失败，请重新 preview')
    signal?.throwIfAborted()
    const batch=randomUUID()
    db.exec('BEGIN IMMEDIATE')
    try{
      const stmt=db.prepare('INSERT OR IGNORE INTO bridge_v1 VALUES(?,?,?,?,?,?,?)')
      let added=0
      for(const r of rows)added+=stmt.run(cwd,...r,batch).changes
      db.exec('COMMIT')
      return {...report,added,batch,total:count()}
    }catch(e){db.exec('ROLLBACK');throw e}
  }
}
