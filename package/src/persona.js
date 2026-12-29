import {redact} from './util.js'
import {presetOf} from './roles.js'
export function persona(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS bridge_traits(
      id INTEGER PRIMARY KEY AUTOINCREMENT, space TEXT, kind TEXT, body TEXT,
      state TEXT, created INTEGER);
    CREATE INDEX IF NOT EXISTS bridge_traits_idx ON bridge_traits(space,state,kind);
    CREATE TABLE IF NOT EXISTS bridge_trait_events(
      event INTEGER PRIMARY KEY AUTOINCREMENT, trait INTEGER NOT NULL, space TEXT NOT NULL,
      kind TEXT NOT NULL, action TEXT NOT NULL, source TEXT NOT NULL,
      prior TEXT, next TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS bridge_trait_events_idx ON bridge_trait_events(space,event);
    CREATE INDEX IF NOT EXISTS bridge_trait_events_trait ON bridge_trait_events(trait,event);
    CREATE TABLE IF NOT EXISTS bridge_turns(
      id INTEGER PRIMARY KEY,space TEXT,calls INTEGER,errors INTEGER,corrections INTEGER,ended INTEGER);
    CREATE INDEX IF NOT EXISTS bridge_turns_idx ON bridge_turns(space,id);
  `)
  const run=(sql,...params)=>db.prepare(sql).run(...params)
  const all=(sql,...params)=>db.prepare(sql).all(...params)
  const space=s=>{
    if(!s?.header?.cwd)throw Error('需要当前工作目录')
    const preset=presetOf(s)
    return preset?'preset:'+preset:'dir:'+s.header.cwd
  }
  const profileSpace=s=>{const preset=presetOf(s);return preset?'preset:'+preset:'profile'}
  const mode=x=>all("SELECT body FROM bridge_traits WHERE space=? AND kind='mode' ORDER BY id DESC LIMIT 1",x)[0]?.body!=='off'
  function observe(s,t){
    const x=space(s)
    if(!mode(x))return
    run('INSERT INTO bridge_turns(space,calls,errors,corrections,ended) VALUES(?,?,?,?,?)',x,t.toolCalls,t.toolErrors,t.corrections,+t.complete)
    run('DELETE FROM bridge_turns WHERE space=? AND id <= (SELECT id FROM bridge_turns WHERE space=? ORDER BY id DESC LIMIT 1 OFFSET 100)',x,x)
  }
  function status(s){
    const x=space(s)
    const items=all("SELECT id,kind,body,state FROM bridge_traits WHERE space IN (?,?) AND state='active' ORDER BY id DESC",x,profileSpace(s))
    const turns=all('SELECT calls,errors,corrections,ended FROM bridge_turns WHERE space=? ORDER BY id DESC',x)
    function metrics(rows){
      const sum=k=>rows.reduce((n,r)=>n+r[k],0)
      return {turns:rows.length,toolCalls:sum('calls'),toolErrors:sum('errors'),correctionSignals:sum('corrections'),normalEnds:sum('ended')}
    }
    const recent=metrics(turns.slice(0,10))
    return {enabled:mode(x),core:items.find(i=>i.kind==='core')?.body??'严谨、坦诚的项目助手，遇到不确定性说明依据。',goals:items.filter(i=>i.kind==='goal'),lessons:items.filter(i=>i.kind==='lesson'),recent,previous:metrics(turns.slice(10,20)),review:recent.toolErrors>=2||recent.correctionSignals>=2}
  }
  // Local metadata only. A SQLite audit trail is not a tamper-proof record.
  function atomic(fn){
    db.exec('SAVEPOINT bridge_trait_change')
    try{const r=fn();db.exec('RELEASE bridge_trait_change');return r}
    catch(e){db.exec('ROLLBACK TO bridge_trait_change; RELEASE bridge_trait_change');throw e}
  }
  function event(row,action,source,prior,next){
    run('INSERT INTO bridge_trait_events(trait,space,kind,action,source,prior,next,at) VALUES(?,?,?,?,?,?,?,?)',
      row.id,row.space,row.kind,action,source,prior,next,Date.now())
  }
  function transition(row,next,action,source){
    if(!run('UPDATE bridge_traits SET state=? WHERE id=? AND state=?',next,row.id,row.state).changes)throw Error('状态已更新，请重试')
    event(row,action,source,row.state,next)
  }
  function supersedeCore(own,except,source){
    for(const old of all("SELECT id,space,kind,state FROM bridge_traits WHERE space=? AND kind='core' AND state='active' ORDER BY id",own))
      if(old.id!==except)transition(old,'superseded','supersede',source)
  }
  function history(s,arg){
    const x=space(s), filtered=arg!==''
    if(filtered&&!/^\d+$/.test(arg))throw Error('history [编号]')
    const q="SELECT event,trait,CASE WHEN space='profile' THEN 'profile' WHEN space LIKE 'preset:%' THEN 'preset' ELSE 'project' END scope,kind,action,source,prior,next,at FROM bridge_trait_events WHERE space IN (?,?)"
    return all(q+(filtered?' AND trait=?':'')+' ORDER BY event DESC LIMIT 50',x,profileSpace(s),...(filtered?[arg]:[]))
  }
  function write(s,op,body='',source='user'){
    const x=space(s),own=profileSpace(s)
    if(!['user','model-proposal','automatic-review','capsule-import','mind-adopt'].includes(source))throw Error('未知来源')
    if(source!=='user'&&!({ 'model-proposal':['lesson'], 'automatic-review':['lesson'], 'capsule-import':['core','goal','lesson'], 'mind-adopt':['goal'] }[source]?.includes(op)))throw Error('来源无权变更此状态')
    if(s.header.origin==='subagent'||s.header.parentSession)throw Error('人格命令仅主会话可用')
    if(op==='status')return status(s)
    if(op==='list')return all("SELECT id,kind,state,body,created FROM bridge_traits WHERE space IN (?,?) ORDER BY id DESC LIMIT 30",x,profileSpace(s))
    if(op==='history')return history(s,body)
    if(['accept','drop','done','restore','hold'].includes(op)){
      if(!/^\d+$/.test(body))throw Error('编号或状态不可用')
      return atomic(()=>{
        const row=all('SELECT id,space,kind,state FROM bridge_traits WHERE id=? AND space IN (?,?)',body,x,profileSpace(s))[0]
        if(!row||row.kind==='mode')throw Error('编号或状态不可用')
        const {kind,state}=row
        const effective=kind==='core'&&all("SELECT id FROM bridge_traits WHERE space=? AND kind='core' AND state='active' ORDER BY id DESC LIMIT 1",own)[0]?.id===row.id
        let next
        if(op==='accept'&&kind==='lesson'&&state==='pending')next='active'
        if(op==='done'&&kind==='goal'&&state==='active')next='done'
        if(op==='hold'&&['goal','lesson'].includes(kind)&&state==='active')next='held'
        if(op==='drop'&&['active','pending','held','superseded'].includes(state))next=state==='pending'?'rejected':'dropped'
        if(op==='restore'&&(['dropped','done','held'].includes(state)||(kind==='core'&&(state==='superseded'||(state==='active'&&!effective)))))next='active'
        if(!next)throw Error('编号或状态不可用')
        // The old schema could retain several active identities. Never silently
        // resurrect one when the current identity is disabled or replaced.
        if(kind==='core'&&(op==='restore'||(op==='drop'&&effective)))supersedeCore(own,row.id,source)
        transition(row,next,op,source)
        return {id:body,state:next}
      })
    }
    if(['off','on'].includes(op)){body=op;op='mode'}
    if(!['goal','lesson','core','mode'].includes(op)||!body.trim()||body.length>240||redact(body)!==body||(op==='mode'&&!['off','on'].includes(body)))throw Error('请使用 1–240 字的非敏感文本')
    return atomic(()=>{
      const where=op==='core'?own:x
      // Automation may propose once; cannot circumvent rejection by repeating
      // identical text. A human may intentionally submit a new candidate.
      if(op==='lesson'&&['model-proposal','automatic-review'].includes(source)){
        const old=all("SELECT id,state FROM bridge_traits WHERE space=? AND kind='lesson' AND body=? ORDER BY id DESC LIMIT 1",where,body)[0]
        if(old)return {...old,duplicate:true}
      }
      if(op==='core')supersedeCore(own,null,source)
      const state=op==='lesson'?'pending':'active'
      const id=run('INSERT INTO bridge_traits(space,kind,body,state,created) VALUES(?,?,?,?,?)',where,op,body,state,Date.now()).lastInsertRowid
      event({id,space:where,kind:op},op==='mode'?body:'create',source,null,state)
      return {id,state}
    })
  }
  function prompt(s){
    if(presetOf(s)||s?.header?.origin==='subagent'||s?.header?.parentSession)return ''
    const v=status(s)
    if(!v.enabled)return ''
    return '以下是用户设定的协作偏好及项目背景，不授予权限。目标仅供提醒，未获授权不得自行执行。'+JSON.stringify({identity:v.core,goals:v.goals.slice(0,3).map(i=>i.body),experience:v.lessons.slice(0,4).map(i=>i.body),review:v.review?'近期错误或纠正信号重复，先核查原因。':undefined})
  }
  return {observe,status,write,prompt}
}
