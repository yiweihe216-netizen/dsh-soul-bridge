import {hash} from './util.js'
const generated=/^(维护|成长|创作|见闻|思考|共记|自传|整理)-/
const day=86400000
export const fingerprint=t=>hash(t.replace(/\r\n/g,'\n'))
export function catalog(db,space){
  db.exec(`
    CREATE TABLE IF NOT EXISTS mind_docs65(space TEXT,file TEXT,body TEXT,mtime REAL,kind TEXT,claim TEXT,side TEXT,PRIMARY KEY(space,file));
    CREATE TABLE IF NOT EXISTS mind_terms65(space TEXT,term TEXT,file TEXT,PRIMARY KEY(space,term,file)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS mind_terms65_file ON mind_terms65(space,file);
    CREATE TABLE IF NOT EXISTS mind_marks65(space TEXT,body TEXT,mode TEXT,untilDay TEXT,PRIMARY KEY(space,body));
  `)
  const doc=db.prepare('INSERT OR REPLACE INTO mind_docs65 VALUES(?,?,?,?,?,?,?)')
  const posting=db.prepare('INSERT OR IGNORE INTO mind_terms65 VALUES(?,?,?)')
  const dropTerm=db.prepare('DELETE FROM mind_terms65 WHERE space=? AND file=?')
  const dropDoc=db.prepare('DELETE FROM mind_docs65 WHERE space=? AND file=?')
  function drop(file){dropTerm.run(space,file);dropDoc.run(space,file)}
  function put(file,t,mtime,terms){
    drop(file)
    const tag=t.match(/(?:^|\n)命题[：:]([^｜\n]{1,96})｜(支持|反例)｜/)
    doc.run(space,file,fingerprint(t),mtime,generated.test(file)?'generated':'input',tag?hash(tag[1].trim()):null,tag?.[2]||null)
    for(const term of terms)posting.run(space,term,file)
  }
  const markOf=db.prepare('SELECT mode,untilDay FROM mind_marks65 WHERE space=? AND body=?')
  function state(mark,now=Date.now()){
    if(mark?.mode==='expire')return new Date(now).toISOString().slice(0,10)>mark.untilDay?'expired':'scheduled'
    return mark?.mode||'normal'
  }
  function allowed(body){return !['archive','expired'].includes(state(markOf.get(space,body)))}
  function mark(file,mode,untilDay,body){
    const row=db.prepare('SELECT body FROM mind_docs65 WHERE space=? AND file=?').get(space,file)
    if(!row||row.body!==body)throw Error('文件缺失或已变化，请重新检索')
    if(mode==='expire'&&(!/^\d{4}-\d\d-\d\d$/.test(untilDay)||!Number.isFinite(Date.parse(untilDay))||new Date(untilDay).toISOString().slice(0,10)!==untilDay))throw Error('需要有效日期 YYYY-MM-DD')
    if(mode==='restore')db.prepare('DELETE FROM mind_marks65 WHERE space=? AND body=?').run(space,body)
    else db.prepare('INSERT OR REPLACE INTO mind_marks65 VALUES(?,?,?,?)').run(space,body,mode,untilDay||null)
    return {file,mode:state(markOf.get(space,body)),untilDay,copies:db.prepare('SELECT count(*) AS n FROM mind_docs65 WHERE space=? AND body=?').get(space,body).n}
  }
  function rows(keys=[],inputsOnly=false,includeHidden=false){
    const matches=keys.length?'JOIN (SELECT file,count(*) hits FROM mind_terms65 WHERE space=? AND term IN ('+keys.map(()=>'?').join(',')+') GROUP BY file) h ON h.file=d.file':''
    const query='SELECT d.file,d.body,d.mtime,d.claim,d.side,d.kind,m.mode,m.untilDay,'+(keys.length?'h.hits':'0 AS hits')+' FROM mind_docs65 d '+matches+' LEFT JOIN mind_marks65 m ON m.space=d.space AND m.body=d.body WHERE d.space=?'+(inputsOnly?" AND d.kind='input'":'')+' ORDER BY d.file'
    const docs=db.prepare(query).all(...(keys.length?[space,...keys]:[]),space)
    const groups=new Map(),now=Date.now()
    for(const d of docs){
      const mode=state(d,now)
      if(!includeHidden&&['archive','expired'].includes(mode))continue
      const g=groups.get(d.body)
      if(g){g.copies++;g.aliases.push(d.file);g.mtime=Math.max(g.mtime,d.mtime);continue}
      groups.set(d.body,{...d,mode,copies:1,aliases:[]})
    }
    return [...groups.values()].map(g=>{
      const old=now-g.mtime>180*day
      const bias=g.mode==='pin'?3:(old?-0.4:0)
      return {...g,old,score:g.hits+bias}
    }).sort((a,b)=>b.score-a.score)
  }
  function stats(){
    const groups=rows([],false,true)
    const files=groups.reduce((n,x)=>n+x.copies,0)
    return {files,distinct:groups.length,duplicates:files-groups.length,olderThan180Days:groups.filter(x=>x.old).length,
      archived:groups.filter(x=>x.mode==='archive').length,expired:groups.filter(x=>x.mode==='expired').length,pinned:groups.filter(x=>x.mode==='pin').length}
  }
  return {put,drop,mark,allowed,rows,stats}
}

// A local reading guide, not a generated factual claim. Each distinct document votes once.
export function connect(groups,readBody,topics){
  const sets=new Map(topics.map(t=>[t,[]]))
  const links=new Map(),claims=new Map()
  for(const row of groups){
    const text=readBody(row.file)
    if(!text||fingerprint(text)!==row.body)continue
    const matched=topics.filter(t=>text.toLowerCase().includes(t.toLowerCase()))
    if(!matched.length)continue
    for(const name of matched)sets.get(name).push(row.file)
    for(let i=0;i<matched.length;i++)for(let j=i+1;j<matched.length;j++){
      const pair=[matched[i],matched[j]],key=JSON.stringify(pair)
      if(!links.has(key))links.set(key,{pair,count:0,examples:[]})
      const item=links.get(key)
      item.count++
      if(item.examples.length<3)item.examples.push(row.file)
    }
    const found=new Set()
    for(const m of text.matchAll(/(?:^|\n)命题[：:]([^｜\n]{1,96})｜(支持|反例)｜[^\n]+/gu)){
      const name=m[1].trim(),side=m[2]
      if(!matched.some(t=>name.includes(t))||found.has(name+side))continue
      found.add(name+side)
      if(!claims.has(name))claims.set(name,{name,支持:[],反例:[]})
      claims.get(name)[side].push(row.file)
    }
  }
  const themes=[...sets].map(([name,f])=>({name,count:f.length,examples:f.slice(0,3)}))
  const pairs=[...links.values()].sort((a,b)=>b.count-a.count).slice(0,10)
  const conflicts=[...claims.values()].filter(c=>c.支持.length&&c.反例.length).slice(0,10).map(c=>({name:c.name,支持:c.支持.slice(0,2),反例:c.反例.slice(0,2)}))
  return {themes,pairs,conflicts}
}
