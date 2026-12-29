import {redact} from './util.js'
import {roleForSession} from './roles.js'
export function growth(db,identity){
  db.exec(`
    CREATE TABLE IF NOT EXISTS bridge_plans(space TEXT PRIMARY KEY,minutes INTEGER,due INTEGER,last TEXT);
    CREATE TABLE IF NOT EXISTS bridge_methods(id INTEGER PRIMARY KEY AUTOINCREMENT,space TEXT,body TEXT,active INTEGER DEFAULT 0,UNIQUE(space,body));
    CREATE TABLE IF NOT EXISTS bridge_trials(method INTEGER,task TEXT,baseline INTEGER,candidate INTEGER,PRIMARY KEY(method,task));
    CREATE TABLE IF NOT EXISTS bridge_reviews(space TEXT,rule TEXT,lesson INTEGER,PRIMARY KEY(space,rule));
  `)
  const run=(q,...a)=>db.prepare(q).run(...a)
  const rows=(q,...a)=>db.prepare(q).all(...a)
  const key=s=>{
    if(roleForSession(s)!=='main'||s?.header?.origin==='subagent'||s?.header?.parentSession)throw Error('Growth is restricted to the main session')
    if(!s?.header?.cwd)throw Error('缺少项目目录')
    return 'dir:'+s.header.cwd
  }
  function atomic(fn){
    db.exec('BEGIN IMMEDIATE')
    try{const result=fn();db.exec('COMMIT');return result}
    catch(e){db.exec('ROLLBACK');throw e}
  }
  function report(s){
    const x=key(s)
    const p=rows('SELECT minutes,due,last FROM bridge_plans WHERE space=?',x)[0]
    const methods=rows(`SELECT m.id,m.body,m.active,count(t.task) pairs,
      coalesce(sum(t.baseline),0) baseline,coalesce(sum(t.candidate),0) candidate,
      coalesce(sum(t.baseline>t.candidate),0) regressions
      FROM bridge_methods m LEFT JOIN bridge_trials t ON t.method=m.id
      WHERE m.space=? GROUP BY m.id ORDER BY m.id DESC`,x)
    return {interval:p?.minutes??0,due:p?.due??null,last:p?.last?JSON.parse(p.last):null,methods}
  }
  function review(s,now){
    const x=key(s),v=identity.status(s)
    if(!v.enabled)return {paused:true}
    const created=[]
    const propose=(rule,body)=>{
      if(rows('SELECT lesson FROM bridge_reviews WHERE space=? AND rule=?',x,rule).length)return
      const {id}=identity.write(s,'lesson',body,'automatic-review')
      run('INSERT INTO bridge_reviews VALUES(?,?,?)',x,rule,id)
      created.push(id)
    }
    if(v.recent.toolErrors>=2)propose('tools','工具执行前检查依赖、路径和参数，失败后先验证原因再重试。')
    if(v.recent.correctionSignals>=2)propose('feedback','执行前核对交付格式与范围，提交前按用户最新要求逐条检查。')
    const r={at:now,recent:v.recent,previous:v.previous,created,openGoals:v.goals.map(g=>g.id)}
    run(`INSERT INTO bridge_plans VALUES(?,0,NULL,?) ON CONFLICT(space) DO UPDATE SET
      last=excluded.last,due=CASE WHEN minutes>0 THEN ?+minutes*60000 END`,x,JSON.stringify(r),now)
    return r
  }
  function tick(now=Date.now()){
    for(const {space} of rows("SELECT space FROM bridge_plans WHERE space LIKE 'dir:%' AND due<=? ORDER BY due LIMIT 32",now)){
      atomic(()=>{
        if(!rows('SELECT space FROM bridge_plans WHERE space=? AND due<=?',space,now).length)return
        if(review({header:{cwd:space.slice(4)}},now).paused)
          run('UPDATE bridge_plans SET due=?+minutes*60000 WHERE space=?',now,space)
      })
    }
  }
  function command(s,op,arg=''){
    const x=key(s)
    if(op==='lab')return report(s)
    if(op==='schedule'){
      if(!/^(0|[1-9]\d{0,4})$/.test(arg)||+arg>10080)throw Error('分钟数应在 0 到 10080 之间')
      run(`INSERT INTO bridge_plans(space,minutes,due) VALUES(?,?,?) ON CONFLICT(space)
        DO UPDATE SET minutes=excluded.minutes,due=excluded.due`,x,+arg,+arg?Date.now()+60000*arg:null)
      return report(s)
    }
    if(op==='review')return atomic(()=>review(s,Date.now()))
    if(op==='skill'){
      const body=arg.trim()
      if(!body||body.length>240||redact(body)!==body)throw Error('需要 1–240 字非敏感流程')
      run('INSERT OR IGNORE INTO bridge_methods(space,body) VALUES(?,?)',x,body)
      return rows('SELECT id,active FROM bridge_methods WHERE space=? AND body=?',x,body)[0]
    }
    if(!['trial','enable','disable','audit'].includes(op))return identity.write(s,op,arg)
    return atomic(()=>{
      const [id,task,b,c,...more]=arg.trim().split(/\s+/)
      const m=report(s).methods.find(a=>String(a.id)===id)
      if(!m)throw Error('本项目没有此流程')
      if(op==='audit')return rows('SELECT * FROM bridge_trials WHERE method=?',id)
      if(op==='trial'){
        if(!task||task.length>64||redact(task)!==task||!['0','1'].includes(b)||!['0','1'].includes(c)||more.length)throw Error('trial 编号 任务代号 原版0或1 候选0或1')
        if(!run('INSERT OR IGNORE INTO bridge_trials VALUES(?,?,?,?)',id,task,+b,+c).changes)throw Error('任务代号重复')
        if(+c<+b)run('UPDATE bridge_methods SET active=0 WHERE id=?',id)
      }else{
        if(op==='enable'){
          if(m.pairs<3||m.regressions||m.candidate<=m.baseline)throw Error('至少三组不同任务、净改善且无退步')
          run('UPDATE bridge_methods SET active=0 WHERE space=?',x)
        }
        run('UPDATE bridge_methods SET active=? WHERE id=?',+(op==='enable'),id)
      }
      return report(s).methods.find(a=>String(a.id)===id)
    })
  }
  function prompt(s){
    const base=identity.prompt(s)
    if(!base)return ''
    const x=key(s)
    const method=rows('SELECT body FROM bridge_methods WHERE space=? AND active=1',x)[0]?.body
    const pending=rows("SELECT id FROM bridge_traits WHERE space=? AND state='pending' ORDER BY id DESC LIMIT 5",x).map(i=>i.id)
    return base+(method?'\n本项目已核准流程（不增加权限）'+JSON.stringify(method):'')+(pending.length?'\n待人工审核的经验编号 '+pending.join(','):'')
  }
  return {tick,command,report,prompt}
}
