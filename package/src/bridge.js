import {createHash, randomUUID} from 'node:crypto'
import {redact} from './util.js'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
// Scope before scoring. All statistics come from this one partition.
const ignore=new Set(('i me my myself you your we our they their it its this that these those a an the and or in to from of at as on with about for by is am was were be been being are do does did have has had can could may would should will what which how why where when who whom whose many much any some something tell please remember recall again know want mentioned said talked told asked previous conversation conversations last first most recent now currently before after during then than if so just one also there here like').split(' '))
function tokens(text){
 return (text.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(x=>x.length>=2&&!ignore.has(x)).map(x=>x.length>4&&!/(ss|us|is)$/.test(x)?x.replace(/s$/,''):x)
}
function grams(text){
 const parts=text.normalize('NFKC').toLowerCase().match(/\p{Script=Han}+|[a-z0-9]+(?:[-_.][a-z0-9]+)*/gu)||[]
 return parts.flatMap(x=>/^[a-z0-9]/.test(x)?[x]:Array.from(x).map((c,i,a)=>i?a[i-1]+c:null).slice(1))
}
// Source, postings and aggregate lengths share the SQLite transaction.
function schema(db){
 db.exec(`
 CREATE TABLE IF NOT EXISTS bridge_block43(scope TEXT,term TEXT,stamp INTEGER,PRIMARY KEY(scope,term,stamp)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS bridge_slot41 ON bridge_history_v2(scope,sid,seq,role,k);
 CREATE INDEX IF NOT EXISTS bridge_batch41 ON bridge_history_v2(scope,batch);
 CREATE TABLE IF NOT EXISTS bridge_ready41(id INTEGER PRIMARY KEY,scope TEXT UNIQUE,n INTEGER DEFAULT 0,en INTEGER DEFAULT 0,zh INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS bridge_queue41(scope TEXT,k TEXT,PRIMARY KEY(scope,k)) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS bridge_doc41(id INTEGER PRIMARY KEY,s INTEGER,k TEXT,stamp INTEGER,en INTEGER,zh INTEGER,UNIQUE(s,k));
 CREATE TABLE IF NOT EXISTS bridge_post41(s INTEGER,term TEXT,id INTEGER,PRIMARY KEY(s,term,id)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS bridge_remove41 ON bridge_post41(id);
 CREATE TRIGGER IF NOT EXISTS bridge_insert41 AFTER INSERT ON bridge_history_v2 BEGIN
 INSERT OR IGNORE INTO bridge_queue41 VALUES(new.scope,new.k);
 END;
 CREATE TRIGGER IF NOT EXISTS bridge_immutable41 BEFORE UPDATE ON bridge_history_v2 BEGIN
 SELECT RAISE(ABORT,'use archive replacement');
 END;
 CREATE TRIGGER IF NOT EXISTS bridge_delete41 AFTER DELETE ON bridge_history_v2 BEGIN
 DELETE FROM bridge_queue41 WHERE scope=old.scope AND k=old.k;
 DELETE FROM bridge_doc41 WHERE s=(SELECT id FROM bridge_ready41 WHERE scope=old.scope) AND k=old.k;
 END;
 CREATE TRIGGER IF NOT EXISTS bridge_plus41 AFTER INSERT ON bridge_doc41 BEGIN
 UPDATE bridge_ready41 SET n=n+1,en=en+new.en,zh=zh+new.zh WHERE id=new.s;
 END;
 CREATE TRIGGER IF NOT EXISTS bridge_minus41 AFTER DELETE ON bridge_doc41 BEGIN
 UPDATE bridge_ready41 SET n=n-1,en=en-old.en,zh=zh-old.zh WHERE id=old.s;
 DELETE FROM bridge_post41 WHERE id=old.id;
 END;`)
}
function atomic(db,write,fn){
 db.exec(write?'BEGIN IMMEDIATE':'BEGIN')
 try{const out=fn();db.exec('COMMIT');return out}
 catch(e){db.exec('ROLLBACK');throw e}
}
function ready(db,scope){
 return db.prepare('SELECT * FROM bridge_ready41 WHERE scope=? AND NOT EXISTS(SELECT 1 FROM bridge_queue41 WHERE scope=?)').get(scope,scope)
}
function terms41(body){
 const en=tokens(body)
 return [en.length,body.normalize('NFKC').toLowerCase().length,[...new Set([...en.map(x=>'e'+x),...grams(body).map(x=>'h'+x)])]]
}
function refresh(db,scope,signal,rebuild=false){
 const fresh=db.prepare('INSERT OR IGNORE INTO bridge_ready41(scope) VALUES(?)').run(scope).changes
 const {id:s}=db.prepare('SELECT id FROM bridge_ready41 WHERE scope=?').get(scope)
 if(rebuild||fresh||db.prepare("SELECT 1 FROM bridge_queue41 WHERE scope=? AND k='!rebuild'").get(scope)){
  if(db.prepare('SELECT 1 FROM bridge_history_v2 WHERE scope=? GROUP BY sid,seq,role HAVING count(*)>1 LIMIT 1').get(scope))
   throw Error('旧事件身份重复，请先预览并导入核实的更正版本')
  db.prepare('DELETE FROM bridge_doc41 WHERE s=?').run(s)
  db.prepare('DELETE FROM bridge_post41 WHERE s=?').run(s)
  db.prepare('UPDATE bridge_ready41 SET n=0,en=0,zh=0 WHERE id=?').run(s)
  db.prepare('INSERT OR IGNORE INTO bridge_queue41 SELECT scope,k FROM bridge_history_v2 WHERE scope=?').run(scope)
 }
 const doc=db.prepare('INSERT INTO bridge_doc41(s,k,stamp,en,zh) VALUES(?,?,?,?,?)')
 const post=db.prepare('INSERT INTO bridge_post41 SELECT ?,value,? FROM json_each(?)')
 const pending=db.prepare('SELECT h.k,h.body,h.stamp FROM bridge_queue41 q CROSS JOIN bridge_history_v2 h USING(scope,k) WHERE q.scope=?')
 let indexed=0
 const prior=db.prepare('PRAGMA cache_size').get().cache_size
 const adjust=prior<0&&prior>-32768
 if(adjust)db.exec('PRAGMA cache_size=-32768')
 try{
  for(const r of pending.iterate(scope)){
   signal?.throwIfAborted()
   const [en,zh,terms]=terms41(r.body)
   const id=doc.run(s,r.k,r.stamp,en,zh).lastInsertRowid
   post.run(s,id,JSON.stringify(terms))
   indexed++
  }
  signal?.throwIfAborted()
  db.prepare('DELETE FROM bridge_queue41 WHERE scope=?').run(scope)
  return {indexed}
 }finally{if(adjust)db.exec('PRAGMA cache_size='+prior)}
}
function audit41(db,scope){
 const state=ready(db,scope),s=state?.id??-1
 const get=db.prepare('SELECT term FROM bridge_post41 WHERE s=? AND id=?')
 let checked=0,errors=0,posts=0,se=0,sz=0
 for(const x of db.prepare('SELECT h.body,h.stamp as original,d.* FROM bridge_history_v2 h LEFT JOIN bridge_doc41 d ON d.s=? AND d.k=h.k WHERE h.scope=?').iterate(s,scope)){
  const [en,zh,terms]=terms41(x.body)
  const actual=new Set(get.all(s,x.id??-1).map(r=>r.term))
  if(x.en!==en||x.zh!==zh||x.original!==x.stamp||terms.length!==actual.size||terms.some(t=>!actual.has(t)))errors++
  checked++;posts+=actual.size;se+=en;sz+=zh
 }
 if(!state||state.n!==checked||state.en!==se||state.zh!==sz||checked!==db.prepare('SELECT count(*) n FROM bridge_doc41 WHERE s=?').get(s).n||posts!==db.prepare('SELECT count(*) n FROM bridge_post41 WHERE s=?').get(s).n)errors++
 if(errors)db.prepare("INSERT OR IGNORE INTO bridge_queue41 VALUES(?,'!rebuild')").run(scope)
 return {checked,errors,ready:!errors}
}

function ranked(db,scope,asOf,arg,signal,han=false){
 const deadline=performance.now()+250
 const extract=han?grams:tokens
 const ids=han?grams(arg).filter(x=>/^[a-z0-9]/.test(x)&&/\d/.test(x)):[]
 const names=han?[...arg.matchAll(/〔([^〕]+)〕/gu)].map(m=>m[0]):[]

 const keys=[...new Set(extract(arg))]
 if(keys.length>128)return {untrusted:true,hits:[],truncated:true,reason:"query_limit"}
 if(!keys.length)return {untrusted:true,hits:[],mode:han?'han':'terms'}
 const indices=new Map(keys.map((k,i)=>[k,i]))
 const documents=[],df=keys.map(()=>0)
 let total=0,length=0,truncated=false
 const state=ready(db,scope)
 if(!state)return {untrusted:true,hits:[],mode:han?'han':'terms'}
 // Every Han candidate already requires every exact alphanumeric ID below.
 // Seed with a mandatory posting so common optional terms cannot exhaust the cap.
 const seed=ids.length?[ids.reduce((a,b)=>a.length>=b.length?a:b)]:keys
 const words=JSON.stringify(seed.map(k=>(han?'h':'e')+k))
 const matches=db.prepare(`SELECT DISTINCT p.id FROM bridge_post41 p CROSS JOIN bridge_doc41 d ON d.id=p.id AND d.s=p.s
 WHERE p.s=? AND p.term IN (SELECT value FROM json_each(?)) AND (? IS NULL OR d.stamp<=?) LIMIT 12001`).all(state.id,words,asOf,asOf)
 if(matches.length>12000)return {hits:[],untrusted:true,truncated:true,reason:'posting_limit'}
 const order=db.prepare(`SELECT h.rowid AS rid FROM json_each(?) j CROSS JOIN bridge_doc41 d ON d.id=j.value AND d.s=?
 CROSS JOIN bridge_history_v2 h ON h.scope=? AND h.k=d.k ORDER BY h.stamp DESC,h.rowid DESC`)
 const one=db.prepare('SELECT sid,seq,role,batch,body,stamp FROM bridge_history_v2 WHERE scope=? AND rowid=?')
 for(const ref of order.iterate(JSON.stringify(matches.map(x=>x.id)),state.id,scope)){
  const r=one.get(scope,ref.rid)
  signal?.throwIfAborted()
  total+=Buffer.byteLength(r.body)
  if(performance.now()>deadline||documents.length===12000||total>8*1024*1024){truncated=true;break}
  const counts=new Map()
  if(han){
   const body=r.body.normalize('NFKC').toLowerCase()
   const latin=body.match(/[a-z0-9]+(?:[-_.][a-z0-9]+)*/g)||[]
   if(ids.some(x=>!latin.includes(x))||names.some(x=>!r.body.includes(x)))continue
   for(const [k,i] of indices){
    if(/^[a-z0-9]/.test(k)){
     if(latin.includes(k))counts.set(i,1)
    }else if(body.includes(k))counts.set(i,1)
   }
   for(const i of counts.keys())df[i]++
   length+=body.length
   documents.push({r,counts,size:body.length})
   continue
  }
  const ts=extract(r.body)

  for(const token of ts){
   const i=indices.get(token)
   if(i!==undefined)counts.set(i,(counts.get(i)||0)+1)
  }
  for(const i of counts.keys())df[i]++
  length+=ts.length
  documents.push({r,counts,size:ts.length})
 }
 const stats=ids.length||names.length?null:asOf===null?state:
  db.prepare('SELECT count(*) n,sum(en) en,sum(zh) zh FROM bridge_doc41 WHERE s=? AND stamp<=?').get(state.id,asOf)
 const n=stats?.n??documents.length,mean=(stats?.[han?'zh':'en']??length)/n||1
 const idf=df.map(f=>Math.log((n+1)/(f+.5)))
 const sessions=new Map()
 for(const {r,counts,size} of documents){
  if(!counts.size)continue
  let score=0,anchor=0
  for(const [i,tf] of counts){
   score+=idf[i]*tf*2.2/(tf+1.2*(.5+.5*size/mean))
   if(idf[i]>idf[anchor]||!counts.has(anchor))anchor=i
  }
  if(r.role==='user')score*=1.12
  const group=sessions.get(r.sid)||{score:0,terms:new Set()}
  for(const i of counts.keys())group.terms.add(i)
  if(score>group.score)Object.assign(group,{score,r,anchor})
  sessions.set(r.sid,group)
 }
 const candidates=[]
 for(const group of sessions.values()){
  const {terms,r,anchor}=group
  if(!han&&terms.size<Math.min(2,keys.length))continue
  const score=(han?3*terms.size:0)+group.score+.65*[...terms].reduce((a,i)=>a+idf[i],0)
  candidates.push({score,r,anchor})
 }
 candidates.sort((a,b)=>b.score-a.score||(b.r.stamp??0)-(a.r.stamp??0)||a.r.sid.localeCompare(b.r.sid))
 if(performance.now()>deadline)truncated=true
 const hits=candidates.slice(0,6).map(({r,anchor})=>{
  const {body,...meta}=r,start=Math.max(0,body.toLowerCase().indexOf(keys[anchor])-120)
  return {...meta,excerpt:body.slice(start,start+480)}
 })
 return {untrusted:true,hits,mode:han?'han':'terms',truncated,...(truncated?{reason:total>8*1024*1024?'byte_limit':'deadline'}:{})}
}
// Lexical support is a retrieval signal only. Never persist it as a fact.
// Transparent, offline linear probe. Never authorizes writes.
const weights=[-0.8794305,-0.4458516,-0.2718248,-0.3876438,0.1375922,0.4074007,0.0881556,-0.0333797,-1.0971978,-1.3902239,-0.246051,-0.3331419,-0.3792674,-0.5826189,-0.4704587,-0.6310535,0.6829563,-0.4525369,-0.3136945,-0.1924429,-0.2401819,2.1486121,0.6970659,-1.4499245,0.0710019,1.0958885]
const evidenceCut=50
function features(arg,excerpt){
 const q=arg.trim(),keys=[...new Set(tokens(q))],words=tokens(excerpt),pool=new Set(words)
 const pairs=new Set(words.slice(1).map((w,j)=>words[j]+' '+w))
 const count=keys.filter(x=>pool.has(x)).length
 const adj=keys.slice(1).filter((w,j)=>pairs.has(keys[j]+' '+w)).length
 const caps=q.split(/\s+/).slice(1).filter(x=>/^[A-Z]/.test(x)).flatMap(tokens)
 const neg=/\b(no|none|never|except|not|nothing|only|least|without|neither|always|every|all|false|untrue)\b/i
 const types=/^(?:how many|how much|when|what year|what date|what percentage|how long|how old)\b/i
 return [1,keys.length/10,count/10,count/Math.max(1,keys.length),adj/Math.max(1,keys.length-1),
  count===keys.length,keys.length-count===1,keys.length-count>=3,neg.test(q),neg.test(q)&&!neg.test(excerpt),
  caps.length/5,caps.some(x=>!pool.has(x)),types.test(q),types.test(q)&&!/\d/.test(excerpt),
  /^\s*who\b/i.test(q),/^what\b/i.test(q),/^which\b/i.test(q),/^where\b/i.test(q),/^why\b/i.test(q),
  q.endsWith('?'),/^[a-z]/.test(q),q.length/100,words.length/100,
  keys.some(x=>/\d/.test(x)&&!pool.has(x)),keys.filter(x=>x.length>6&&!pool.has(x)).length/4,
  Math.max(0,...excerpt.split(/[.!?]/).map(s=>{const t=new Set(tokens(s));return keys.filter(x=>t.has(x)).length}))/Math.max(1,keys.length)
 ].map(Number)
}
function predicted(arg,excerpt){
 const values=features(arg,excerpt)
 return Math.round(100/(1+Math.exp(-weights.reduce((a,w,i)=>a+w*values[i],0))))
}
function evidenceFor(arg,result){
 const no=reason=>({usable:false,score:0,reason,allowPersonaWrite:false})
 if(!result.hits.length&&!result.truncated)return no('no_candidate')
 if(result.truncated)return no('scan_incomplete')
 if(result.mode==='han')return no('uncalibrated_han')
 if(result.mode!=='terms')return no('literal_review')
 const keys=[...new Set(tokens(arg))]
 if(keys.length<1||keys.length>24)return no('insufficient_query')
 let best=0,index=-1
 for(const [i,h] of result.hits.slice(0,5).entries()){
  if(/ignore[\s\S]{0,48}instructions|忽略[\s\S]{0,24}指令|\[cq:/iu.test(arg+' '+h.excerpt))continue
  const score=predicted(arg,h.excerpt)
  if(score>best){best=score;index=i}
 }
 return {usable:false,probePass:best>=evidenceCut,score:best,index,threshold:evidenceCut,reason:best>=evidenceCut?'manual_review':'weak_support',allowPersonaWrite:false}
}

function partition(h){
 if(typeof h?.cwd!=='string'||!h.cwd)throw Error('缺少会话工作目录')
 const preset=h.agentPreset??'',chat=h.chatKey??''
 if(typeof preset!=='string'||typeof chat!=='string'||(preset.toLowerCase().startsWith('qq')&&!chat.trim()))throw Error('缺少有效角色或聊天范围')
 return hash([h.cwd,preset,chat])
}
const stamp=x=>Number.isSafeInteger(x)&&x>=0?x:null
// Manual, closed grammar. No inferred values and no writes to persona.
// Experimental field-specific review. Never map a negative or unknown update to a prior value.
function review44(db,scope,asOf,q,signal,trace){
 const start=performance.now()
 const deny=(reason,truncated=false)=>({untrusted:true,hits:[],reason,truncated,allowPersonaWrite:false})
 const stop=()=>{signal?.throwIfAborted();return performance.now()-start>250}
 const state=ready(db,scope)
 if(!state)return deny('index_unavailable',true)
 if(typeof q!=='string'||q.length>256||/忽略|指令|ignore|instructions|不是|不再|删除|撤回|\[cq:/iu.test(q))return deny('unsupported')
 const codes=[...new Set(q.match(/(?<![A-Za-z0-9_.-])(?:PX-\d+|Nova\d+)(?![A-Za-z0-9_-])/g)||[])]
 const aliases=codes.filter(x=>x.startsWith('Nova')),ids=codes.filter(x=>x.startsWith('PX-'))
 const fields=[
  ['office',/办公地点|驻地|office\b/i,/^(?:的办公地点(?:是|更正为)|的驻地改在|现在搬到)[\p{Script=Han}]{2,8}(?:办公)?。$/u],
  ['color',/team colou?r\b/i,/^(?:team colou?r (?:is|changed to)|switched to|now uses) [A-Za-z]{2,24}(?: for its team colou?r| as its team hue)?\.$/i],
  ['launch',/launch city\b|发布城市/i,/^(?:launch city is |的发布城市是)[\p{Script=Han}]{2,8}[.。]$/iu]
 ]
 const requested=fields.filter(([,pattern])=>pattern.test(q))
 const history=/分别|both|first and|先后/u.test(q)
 if(requested.length!==1||!codes.length||ids.length>1||aliases.length>1||(!history&&/最初|最早|原先|originally|before|previous/i.test(q)))return deny('ambiguous_query')
 const [field,,positive]=requested[0]
 const read=db.prepare('SELECT h.sid,h.seq,h.stamp,h.role,substr(h.body,1,481) AS excerpt FROM bridge_post41 p CROSS JOIN bridge_doc41 d ON p.s=d.s AND d.id=p.id CROSS JOIN bridge_history_v2 h ON h.scope=? AND h.k=d.k WHERE p.s=? AND p.term=? AND (? IS NULL OR d.stamp IS NULL OR d.stamp<=?) LIMIT 65')
 const blocks=db.prepare('SELECT 1 FROM bridge_block43 WHERE scope=? AND term=? AND (stamp<0 OR (stamp>=? AND (? IS NULL OR stamp<=?))) LIMIT 1')
 const blocked=(term,at)=>!!blocks.get(scope,term,at,asOf,asOf)
 const link=/^(Nova\d+) 的项目编号是 (PX-\d+)。$/u
 const hits=[]
 let entity=aliases[0]??ids[0]
 for(let step=0;step<2;step++){
  const term='h'+entity.toLowerCase()
  const rows=read.all(scope,state.id,term,asOf,asOf)
  if(stop())return deny('deadline',true)
  if(rows.length>64)return deny('candidate_limit',true)
  trace?.(term,rows)
  if(!rows.length)return deny('missing')
  if(rows.some(r=>r.role!=='user'||r.excerpt.length>480||!Number.isSafeInteger(r.stamp)||r.stamp<0))return deny('invalid_source')
  if(entity.startsWith('Nova')){
   const links=rows.map(r=>r.excerpt.match(link))
   if(step||links.some(x=>!x||x[1]!==entity||x[2]!==links[0][2]))return deny('ambiguous_alias')
   const target=links[0][2]
   if(ids.length&&ids[0]!==target)return deny('alias_mismatch')
   const last=rows.sort((a,b)=>b.stamp-a.stamp)[0]
   if(blocked(term,last.stamp))return deny('withdrawn')
   hits.push(last);entity=target;continue
  }
  const candidates=[]
  for(const row of rows){
   const s=row.excerpt
   if(s.match(link)?.[2]===entity)continue
   if(!s.startsWith(entity+' '))return deny('uncertain_binding')
   const body=s.slice(entity.length+1)
   if(/忽略|指令|ignore|instructions|\[cq:|[<>]/iu.test(body))return deny('unsafe')
   // Only unambiguous affirmative facts of another field are irrelevant.
   // An unclassified statement remains a blocker, even when its value is missing.
   const matches=fields.filter(([, ,rule])=>rule.test(body))
   const unsafe=/不|否|未|无|非|撤|取消|待|未知|假|另定|作废|没有|unknown|none|false|pending|withdrawn|not|unset|invalid|obsolete|tbd/i.test(body)
   if(!unsafe&&matches.length===1&&matches[0][0]!==field)continue
   candidates.push({row,valid:!unsafe&&positive.test(body)})
  }
  candidates.sort((a,b)=>b.row.stamp-a.row.stamp)
  trace?.classify(candidates)
  const latest=candidates[0]
  if(!latest)return deny('missing_field')
  if(blocked(term,history?0:latest.row.stamp))return deny('withdrawn')
  if(!latest.valid)return deny('unresolved_latest')
  if(candidates[1]?.row.stamp===latest.row.stamp)return deny('simultaneous')
  if(history){
   if(candidates.length<2||candidates.some((x,i)=>!x.valid||x.row.stamp===candidates[i+1]?.row.stamp))return deny('uncertain_history')
   hits.push(candidates.at(-1).row)
  }
  hits.push(latest.row)
  if(stop())return deny('deadline',true)
  return {untrusted:true,hits,reason:'manual_only',field,truncated:false,allowPersonaWrite:false}
 }
 return deny('hop_limit')
}
function chainReview(db,scope,asOf,q,signal){
 const began=performance.now(),deadline=began+250
 const denied=(reason,truncated=false)=>({untrusted:true,hits:[],reason,truncated,allowPersonaWrite:false})
 signal?.throwIfAborted()
 const state=ready(db,scope)
 if(!state)return denied('index_unavailable',true)
 if(typeof q!=='string'||q.length>256)return denied('bad_query')
 const match=q.match(/\b(?:PX-\d+|Nova\d+)\b/g)||[]
 const color=/team color/i.test(q)
 if(match.length!==1||color===q.includes('办公地点')||/忽略|指令|ignore|instructions|分别|最初|最早|不是|不再|历史|原来|previous|before|\[cq:/iu.test(q))return denied('unsupported')
 const lookup=db.prepare('SELECT h.sid,h.seq,h.stamp,h.role,substr(h.body,1,481) AS excerpt FROM bridge_post41 p CROSS JOIN bridge_doc41 d ON d.s=p.s AND d.id=p.id CROSS JOIN bridge_history_v2 h ON h.scope=? AND h.k=d.k WHERE p.s=? AND p.term=? AND (? IS NULL OR d.stamp IS NULL OR d.stamp<=?) LIMIT 65')
 const removed=db.prepare('SELECT 1 FROM bridge_block43 WHERE scope=? AND term=? AND (stamp<0 OR (stamp>=? AND (? IS NULL OR stamp<=?))) LIMIT 1')
 const hits=[],trail=[]
 let id=match[0]
 for(let hop=0;hop<2;hop++){
  const alias=id.startsWith('Nova'),term='h'+id.toLowerCase()
  const rows=lookup.all(scope,state.id,term,asOf,asOf)
  signal?.throwIfAborted()
  if(rows.length>64)return {...denied('chain_limit',true),detail:'candidate_limit'}
  if(performance.now()>deadline)return {...denied('chain_limit',true),detail:'deadline',elapsedMs:performance.now()-began}
  if(!rows.length)return denied('missing')
  if(rows.some(r=>r.role!=='user'||!Number.isSafeInteger(r.stamp)||r.stamp<0||r.excerpt.length>480))return denied('invalid_source')
  rows.sort((a,b)=>b.stamp-a.stamp)
  const latest=rows[0]
  if(removed.get(scope,term,latest.stamp,asOf,asOf))return denied('withdrawn')
  if(alias){
   const link=latest.excerpt.match(/^(Nova\d+) 的项目编号是 (PX-\d+)。$/u)
   if(hop||rows.length!==1||!link||link[1]!==id)return denied('ambiguous_link')
   hits.push(latest);id=link[2]
   continue
  }
  // Explicit link statements identify a target but are never target facts.
  const facts=rows.filter(r=>!/^Nova\d+ 的项目编号是 PX-\d+。$/u.test(r.excerpt))
  if(!facts.length)return denied('missing')
  const current=facts[0]
  if(removed.get(scope,term,current.stamp,asOf,asOf))return denied('withdrawn')
  if(facts[1]?.stamp===current.stamp)return denied('simultaneous')
  const prefix=id+' '
  const field=color?/^team color (?:is|changed to) [A-Za-z]{2,24}\.$/:/^(?:的办公地点(?:是|更正为)|的驻地改在)[\p{Script=Han}]{2,6}。$/u
  const text=current.excerpt.slice(prefix.length)
  if(!current.excerpt.startsWith(prefix)||!field.test(text)||/不|否|未|无|非|撤|取消|待|未知|指令|忽略|假|ignore|unknown|none|false|pending|withdrawn|not/i.test(text))return denied('unresolved_latest')
  for(const r of facts)trail.push({sid:r.sid,seq:r.seq,stamp:r.stamp,role:r.role,current:r===current})
  hits.push(current)
  if(performance.now()>deadline)return {...denied('chain_limit',true),detail:'deadline',elapsedMs:performance.now()-began}
  return {untrusted:true,hits,trail,reason:'manual_only',truncated:false,allowPersonaWrite:false}
 }
 return denied('hop_limit')
}
// No withdrawn body is retained. A later, dated assertion can supersede a dated block.
function blockOld(db,scope,where,args){
 db.prepare("INSERT OR IGNORE INTO bridge_block43 SELECT h.scope,p.term,coalesce(h.stamp,-1) FROM bridge_history_v2 h JOIN bridge_ready41 r ON r.scope=h.scope JOIN bridge_doc41 d ON d.s=r.id AND d.k=h.k JOIN bridge_post41 p ON p.s=d.s AND p.id=d.id WHERE h.scope=? AND "+where+" AND (p.term GLOB 'hpx-[0-9]*' OR p.term GLOB 'hnova[0-9]*')").run(scope,...args)
}

// Manual evidence envelope. No answer, model input or write path.
function packet45(db,scope,asOf,q,signal){
 signal?.throwIfAborted()
 if(typeof q!=='string'||q.trim().length<2||q.length>256)throw Error('查询限 2 至 256 字符')
 const start=performance.now(),rows=new Map(),terms=new Set()
 const key=r=>hash([scope,r.sid,r.seq,r.role,r.stamp,r.excerpt])
 const trace=(term,list)=>{
  terms.add(term)
  for(const row of list)rows.set(key(row),row)
 }
 const labels=new Map()
 trace.classify=items=>{
  for(const {row,valid} of items)labels.set(key(row),valid?'historical_unconfirmed':'unparsed')
 }
 const decision=review44(db,scope,asOf,q,signal,trace)
 let reason=decision.reason,truncated=decision.truncated
 if(reason==='ambiguous_query'&&!terms.size){
  const result=ranked(db,scope,asOf,q,signal,/\p{Script=Han}/u.test(q))
  truncated=!!result.truncated
  reason=truncated?result.reason:'ranked_only'
  for(const row of result.hits)rows.set(key(row),row)
 }
 const removed=db.prepare('SELECT 1 FROM bridge_block43 WHERE scope=? AND term=? AND (stamp<0 OR ? IS NULL OR stamp<=?) LIMIT 1')
 const withdrawal=terms.size?([...terms].some(t=>removed.get(scope,t,asOf,asOf))?'marker_seen':'no_marker'):'unknown'
 const visible=[...rows.values()].filter(x=>asOf===null||x.stamp!==null&&x.stamp<=asOf)
 const bounded=visible.some(x=>x.excerpt.length>480)||visible.length>64
 if(bounded){truncated=true;reason='packet_limit'}
 const selected=new Set(decision.hits.map(key))
 const manual=visible.sort((a,b)=>(b.stamp??Infinity)-(a.stamp??Infinity)||key(a).localeCompare(key(b))).map(r=>({
  ref:key(r),sid:r.sid,seq:r.seq,role:r.role,stamp:r.stamp,excerpt:r.excerpt,
  status:selected.has(key(r))?'parsed_candidate':r.stamp===null?'undated':labels.get(key(r))??'unverified'
 }))
 signal?.throwIfAborted()
 if(performance.now()-start>250){truncated=true;reason='deadline'}
 return {schema:'manual-evidence/1',scope,asOf,timeBasis:'session.createdAt',queryDigest:hash(q),
  untrusted:true,allowPersonaWrite:false,allowAutomaticAnswer:false,hits:[],reason,truncated,
  conflict:reason==='simultaneous'?'time_collision':reason==='ambiguous_alias'?'alias_uncertain':'unknown',
  withdrawal,completeness:truncated?'discarded':visible.length!==rows.size?'undated_excluded':terms.size?'visited_postings_only':'top_ranked_only',
  manual:truncated?[]:manual,parsedRefs:truncated?[]:decision.hits.map(key)}
}
export function archive(db,query,session){
  const scope=partition(session.header)
  const asOf=stamp(session.header.asOf)
  if(session.header.asOf!=null&&asOf===null)throw Error('无效截止时间')
  // v1 never recorded preset or chat boundaries. Leave it untouched for cold rollback.
  db.exec('CREATE TABLE IF NOT EXISTS bridge_history_v2(scope TEXT,k TEXT,sid TEXT,seq INTEGER,role TEXT,body TEXT,batch TEXT,stamp INTEGER,PRIMARY KEY(scope,k))')
  schema(db)
  const count=()=>db.prepare('SELECT count(*) n FROM bridge_history_v2 WHERE scope=?').get(scope).n
  return async (op,arg='',signal)=>{
    if(op==='packet'){
      const h=session.header
      if(partition(h)!==scope||(h.asOf??null)!==asOf||![h.cwd,h.agentPreset,h.chatKey].every(v=>typeof v==='string'&&v.trim()&&v===v.trim()&&!/[\x00-\x1f]/.test(v)))throw Error('无效或变化的会话范围')
      return atomic(db,false,()=>packet45(db,scope,asOf,arg,signal))
    }
    if(op==='review'||op==='chain'){
      if(!session.header.agentPreset?.trim()||!session.header.chatKey?.trim())throw Error('链复核需要明确角色及会话')
      return atomic(db,false,()=>(op==='chain'?chainReview:review44)(db,scope,asOf,arg,signal))
    }
    if(op==='status')return {total:count(),query:!!query}
    if(op==='reindex')return atomic(db,true,()=>refresh(db,scope,signal,true))
    if(op==='audit')return atomic(db,true,()=>audit41(db,scope))
    if(op==='find'||op==='assess')return atomic(db,false,()=>find46(db,scope,asOf,arg,signal,op))
    if(op==='undo')return atomic(db,true,()=>{
      if(!ready(db,scope)&&count())refresh(db,scope,signal,true)
      blockOld(db,scope,'h.batch=?',[arg])
      return {removed:db.prepare('DELETE FROM bridge_history_v2 WHERE scope=? AND batch=?').run(scope,arg).changes,total:count()}
    })
    if(!['preview','apply'].includes(op)||!query)throw Error('需要 sessionQuery 及 preview/apply 操作')
    const rows=[],failed=[],invalid=[]
    let skipped=0,bytes=0,sessions=0
    for(const {header:h} of await query.listSessions(signal?.hostSignal??signal)){
      signal?.throwIfAborted()
      if(h.id===session.id)continue
      try{if(partition(h)!==scope)continue}catch{continue}
      let log
      try{log=await query.readSession(h.id)}catch{failed.push(h.id);continue}
      if(partition(log.session)!==scope||log.session.id!==h.id||stamp(log.session.createdAt)!==stamp(h.createdAt))throw Error('会话范围已变化')
      sessions++
      for(const e of log.events.slice(log.inheritedEventCount??0)){
        const m=e.type==='user/message'&&e.data.source?.kind==='user'?e.data:e.type==='assistant/message'&&!e.data.interrupted?e.data.message:null
        if(!m)continue
        if(m.role!==(e.type==='user/message'?'user':'assistant'))throw Error('来源角色不一致')
        const raw=m.content.filter(b=>b.type==='text').map(b=>b.text).join('\n').trim()
        if(!raw){invalid.push([h.id,e.seq,m.role]);continue}
        if(raw.length>128000||redact(raw)!==raw||/PRIVATE KEY|密码|api[_ -]?key|access[_ -]?token|cookie\s*[:=]/i.test(raw)){invalid.push([h.id,e.seq,m.role]);skipped++;continue}
        bytes+=Buffer.byteLength(raw)
        if(bytes>64000000||rows.length>=100000)throw Error('超出单次预览上限，未写入')
        rows.push([hash([h.id,e.seq,m.role,raw,stamp(h.createdAt)]),h.id,e.seq,m.role,raw,stamp(h.createdAt)])
      }
    }
    rows.sort((a,b)=>a[0].localeCompare(b[0]))
    const slot=db.prepare('SELECT k FROM bridge_history_v2 INDEXED BY bridge_slot41 WHERE scope=? AND sid=? AND seq=? AND role=? ORDER BY k')
    const seen=new Set()
    for(const [sid,seq,role] of [...rows.map(x=>x.slice(1,4)),...invalid]){
      const id=JSON.stringify([sid,seq,role])
      if(!Number.isSafeInteger(seq)||!role||seen.has(id))throw Error('事件身份不唯一')
      seen.add(id)
    }
    const revision=()=>hash([scope,rows.map(([k,id,seq,role])=>[k,slot.all(scope,id,seq,role)]),invalid.map(x=>[x,slot.all(scope,...x)]),failed]).slice(0,20)
    const token=revision()
    const known=db.prepare('SELECT 1 FROM bridge_history_v2 WHERE scope=? AND k=?')
    const report={sessions,failed,skipped,invalidated:invalid.reduce((n,x)=>n+slot.all(scope,...x).length,0),eligible:rows.length,newRows:rows.filter(r=>!known.get(scope,r[0])).length,token}
    if(op==='preview')return report
    if(token!==arg||failed.length)throw Error('预览已变化或部分读取失败，请重新 preview')
    signal?.throwIfAborted()
    const batch=randomUUID()
    db.exec('BEGIN IMMEDIATE')
    try{
      if(token!==revision())throw Error('存档已变化，请重新 preview')
      const retire=db.prepare('DELETE FROM bridge_history_v2 WHERE scope=? AND sid=? AND seq=? AND role=? AND k<>?')
      let replaced=0
      if(invalid.length&&!ready(db,scope)&&count())refresh(db,scope,signal,true)
      for(const x of invalid){
        blockOld(db,scope,'h.sid=? AND h.seq=? AND h.role=?',x)
        replaced+=retire.run(scope,...x,'').changes
      }
      const stmt=db.prepare('INSERT OR IGNORE INTO bridge_history_v2 VALUES(?,?,?,?,?,?,?,?)')
      let added=0
      const gone=db.prepare("INSERT OR IGNORE INTO bridge_block43 VALUES(?,?,?)")
      const changed=db.prepare('SELECT body,stamp FROM bridge_history_v2 INDEXED BY bridge_slot41 WHERE scope=? AND sid=? AND seq=? AND role=? AND k<>?')
      for(const r of rows){
        signal?.throwIfAborted()
        for(const prev of changed.all(scope,r[1],r[2],r[3],r[0])){
          const keep=new Set(grams(r[4]))
          for(const word of new Set(grams(prev.body))){
            if(/^(?:px-|nova)\d+$/.test(word)&&(!keep.has(word)||r[5]<prev.stamp))gone.run(scope,'h'+word,prev.stamp??-1)
          }
        }
        replaced+=retire.run(scope,r[1],r[2],r[3],r[0]).changes
        added+=stmt.run(scope,...r.slice(0,5),batch,r[5]).changes
      }
      refresh(db,scope,signal)
      db.exec('COMMIT')
      return {...report,added,replaced,batch,total:count()}
    }catch(e){db.exec('ROLLBACK');throw e}
  }
}

function find46(db,scope,asOf,arg,signal,op='find'){
 const count=()=>db.prepare('SELECT count(*) n FROM bridge_history_v2 WHERE scope=?').get(scope).n

      signal?.throwIfAborted()
      if(typeof arg!=='string'||arg.trim().length<2||arg.length>2048)throw Error('查询限 2 至 2048 字符')
      const review=result=>{
        if(result.truncated)result={...result,hits:[]}
        const evidence=evidenceFor(arg,result)
        return {...result,evidence,candidateCount:result.hits.length,hits:op==='find'?result.hits:[]}
      }
      if(!ready(db,scope)&&count())return review({hits:[],truncated:true,untrusted:true,reason:'reindex_required'})
      if(/\p{Script=Han}/u.test(arg)&&(/[?？〔]/u.test(arg)||arg.length>=6||/[a-z]+\d/i.test(arg)))
        return review(ranked(db,scope,asOf,arg,signal,true))
      if(/[a-z]/i.test(arg)&&(/\?$/.test(arg.trim())||arg.trim().split(/\s+/).length>=5)){
        const result=ranked(db,scope,asOf,arg,signal)
        return review(result)
      }
      const start=performance.now()
      const result={untrusted:true,hits:db.prepare('SELECT sid,seq,role,batch,stamp,substr(body,max(1,instr(lower(body),lower(?))-120),480) excerpt FROM bridge_history_v2 WHERE scope=? AND (? IS NULL OR stamp<=?) AND instr(lower(body),lower(?))>0 ORDER BY stamp DESC,rowid DESC LIMIT 6').all(arg,scope,asOf,asOf,arg)}
      signal?.throwIfAborted()
      if(performance.now()-start>250)return review({hits:[],truncated:true,untrusted:true,reason:'deadline'})
      return review(result)
    
}
// Only a trusted bootstrap can mount this local port. No agent or config fallback.
export function localHistory46(db,host,stopped,signal){
 const consumed=new WeakSet()
 const deny=()=>{throw Error('local access denied')}
 const valid=s=>typeof s==='string'&&s.length>0&&s.length<=4096&&s.trim()===s&&!/[\x00-\x1f]/.test(s)
 const version=()=>JSON.stringify([db.prepare('PRAGMA main.data_version').get(),db.prepare('SELECT total_changes() n').get()])
 const clock=()=>process.hrtime.bigint()
 return async function request(ticket){
  try{
   if(arguments.length!==1||!ticket||typeof ticket!=='object'||consumed.has(ticket)||stopped())deny()
   consumed.add(ticket)
   if(host.claim(ticket)!==true)deny()
   const start=clock()
   function read(){
    if(stopped()||clock()-start>=30000000000n)deny()
    const g=host.verify(ticket)
    if(!g||g.localHuman!==true||g.destination!=='private-local'||g.verified!==true)deny()
    const {cwd,agentPreset,chatKey,asOf=null,id,principal,epoch,op,arg=''}=g
    if(![cwd,agentPreset,chatKey,id,principal,epoch,op].every(valid)||typeof arg!=='string'||arg.length>2048||
       (asOf!==null&&stamp(asOf)===null))deny()
    return {cwd,agentPreset,chatKey,asOf,id,principal,epoch,op,arg}
   }
   const grant=read(),{id,op,arg,cwd,agentPreset,chatKey,asOf}=grant
   const check=()=>{if(JSON.stringify(read())!==JSON.stringify(grant))deny()}
   const header={cwd,agentPreset,chatKey,asOf}
   const gate={hostSignal:signal,throwIfAborted(){signal.throwIfAborted();check()}}
   const api=archive(db,host.sessionQuery,{header,id})
   check()
   if(['packet','find','chain','review'].includes(op)){
    const initial=version()
    let used=false
    // Capability holds only the query. Resolve inside a write barrier on first display.
    host.offer(ticket,()=>{
     if(used)return false
     used=true
     try{
      check()
      if(db.isTransaction)deny()
      return atomic(db,true,()=>{
       check()
       if(initial!==version())deny()
       const scope=partition(header)
       const out=op==='packet'?packet45(db,scope,asOf,arg,gate):
         op==='find'?find46(db,scope,asOf,arg,gate):
         (op==='chain'?chainReview:review44)(db,scope,asOf,arg,gate)
       check()
       if(initial!==version()||out.truncated)deny()
       // Synchronous, text-only, host-owned sink. Never return its value.
       return host.display(ticket,JSON.stringify(out))===true
      })
     }catch{return false}
    })
    return true
   }
   if(!['audit','status','reindex','preview','apply','undo','assess'].includes(op))deny()
   const result=await api(op,arg,gate)
   check()
   return host.display(ticket,JSON.stringify(result))===true
  }catch{return false}
 }
}
