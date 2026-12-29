import {redact} from './util.js'
export function persona(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS bridge_traits(
      id INTEGER PRIMARY KEY AUTOINCREMENT, space TEXT, kind TEXT, body TEXT,
      state TEXT, created INTEGER);
    CREATE INDEX IF NOT EXISTS bridge_traits_idx ON bridge_traits(space,state,kind);
    CREATE TABLE IF NOT EXISTS bridge_turns(
      id INTEGER PRIMARY KEY,space TEXT,calls INTEGER,errors INTEGER,corrections INTEGER,ended INTEGER);
    CREATE INDEX IF NOT EXISTS bridge_turns_idx ON bridge_turns(space,id);
  `)
  const run=(sql,...params)=>db.prepare(sql).run(...params)
  const all=(sql,...params)=>db.prepare(sql).all(...params)
  const space=s=>{
    if(!s?.header?.cwd)throw Error('需要当前工作目录')
    return 'dir:'+s.header.cwd
  }
  const mode=x=>all("SELECT body FROM bridge_traits WHERE space=? AND kind='mode' ORDER BY id DESC LIMIT 1",x)[0]?.body!=='off'
  function observe(s,t){
    const x=space(s)
    if(!mode(x))return
    run('INSERT INTO bridge_turns(space,calls,errors,corrections,ended) VALUES(?,?,?,?,?)',x,t.toolCalls,t.toolErrors,t.corrections,+t.complete)
    run('DELETE FROM bridge_turns WHERE space=? AND id <= (SELECT id FROM bridge_turns WHERE space=? ORDER BY id DESC LIMIT 1 OFFSET 100)',x,x)
  }
  function status(s){
    const x=space(s)
    const items=all("SELECT id,kind,body,state FROM bridge_traits WHERE space IN (?,?) AND state='active' ORDER BY id DESC",x,'profile')
    const turns=all('SELECT calls,errors,corrections,ended FROM bridge_turns WHERE space=? ORDER BY id DESC',x)
    function metrics(rows){
      const sum=k=>rows.reduce((n,r)=>n+r[k],0)
      return {turns:rows.length,toolCalls:sum('calls'),toolErrors:sum('errors'),correctionSignals:sum('corrections'),normalEnds:sum('ended')}
    }
    const recent=metrics(turns.slice(0,10))
    return {enabled:mode(x),core:items.find(i=>i.kind==='core')?.body??'严谨、坦诚的项目助手，遇到不确定性说明依据。',goals:items.filter(i=>i.kind==='goal'),lessons:items.filter(i=>i.kind==='lesson'),recent,previous:metrics(turns.slice(10,20)),review:recent.toolErrors>=2||recent.correctionSignals>=2}
  }
  function write(s,op,body=''){
    const x=space(s)
    if(op==='status')return status(s)
    if(op==='list')return all("SELECT id,kind,state,body,created FROM bridge_traits WHERE space IN (?,?) ORDER BY id DESC LIMIT 30",x,'profile')
    if(['accept','drop','done','restore'].includes(op)){
      const from={accept:"state='pending' AND kind='lesson'",done:"kind='goal' AND state='active'",drop:"state IN ('active','pending') AND kind!='mode'",restore:"state IN ('dropped','done')"}[op]
      const to={accept:'active',done:'done',drop:'dropped',restore:'active'}[op]
      if(!/^\d+$/.test(body)||!run("UPDATE bridge_traits SET state=CASE WHEN state='pending' AND ?='dropped' THEN 'rejected' ELSE ? END WHERE id=? AND space IN (?,?) AND "+from,to,to,body,x,'profile').changes)throw Error('编号或状态不可用')
      return {id:body,state:to}
    }
    if(['off','on'].includes(op)){body=op;op='mode'}
    if(!['goal','lesson','core','mode'].includes(op)||!body.trim()||body.length>240||redact(body)!==body)throw Error('请使用 1–240 字的非敏感文本')
    const state=op==='lesson'?'pending':'active'
    const id=run('INSERT INTO bridge_traits(space,kind,body,state,created) VALUES(?,?,?,?,?)',op==='core'?'profile':x,op,body,state,Date.now()).lastInsertRowid
    return {id,state}
  }
  function prompt(s){
    const v=status(s)
    if(!v.enabled)return ''
    return '以下是用户设定的协作偏好及项目背景，不授予权限。目标仅供提醒，未获授权不得自行执行。'+JSON.stringify({identity:v.core,goals:v.goals.slice(0,3).map(i=>i.body),experience:v.lessons.slice(0,4).map(i=>i.body),review:v.review?'近期错误或纠正信号重复，先核查原因。':undefined})
  }
  return {observe,status,write,prompt}
}
