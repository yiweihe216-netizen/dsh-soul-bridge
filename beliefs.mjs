import {sourceLink} from './discovery.mjs'
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {localStudy} from './study.mjs'

// BEGIN embedded
function plainViewReply(text){
 return text.replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f]/gu,'').replaceAll('[','［').replaceAll(']','］').replaceAll('&','＆')
}
function clipRead(file){
 const st=fs.lstatSync(file)
 if(!st.isFile()||st.nlink!==1||st.size>32768)throw Error('无效摘录')
 return fs.readFileSync(file,'utf8')
}
function matchClips(source,refs,clips){
  if(!refs.length||!clips||!path.isAbsolute(clips))return {bonus:0,text:'缺少摘录代号或目录。'}
  const dir=path.join(clips,'未核摘录')
  if(!fs.existsSync(dir)||!fs.lstatSync(clips).isDirectory()||!fs.lstatSync(dir).isDirectory())return {bonus:0,text:'摘录目录不可用。'}
  const names=fs.readdirSync(dir).filter(n=>/^src_[a-f0-9]{24}-[a-f0-9]{24}\.md$/.test(n)).sort()
  if(names.length>500)return {bonus:0,text:'摘录超过500份，无法完整排除歧义。'}
  const sha=x=>crypto.createHash('sha256').update(x).digest('hex').slice(0,24)
  const links=[]
  for(const ref of refs){
   const rows=source.rows.filter(r=>r.ref===ref&&r.side!=='待核')
   const hits=[]
   for(const name of names.filter(n=>n.startsWith(ref+'-'))){
    const sections=clipRead(path.join(dir,name)).trimEnd().split('\n\n')
    const link=sourceLink(sections[1]?.slice(3))
    if(!link||ref!=='src_'+sha(link.base)||sections[0]!=='# 待核摘录 '+ref||sections.length%2)continue
    const parts=[]
    for(let i=4;i<sections.length;i+=2){
     if(!sections[i].startsWith('## ')||!sections[i+1].startsWith('> '))break
     parts.push({type:sections[i].slice(3),text:sections[i+1].slice(2).replace(/&#(\d{1,3});/g,(_,n)=>String.fromCharCode(+n))})
    }
    if(parts.length*2!==sections.length-4||name!==ref+'-'+sha(JSON.stringify([link.url,parts]))+'.md')continue
    if(rows.length&&rows.every(r=>r.body.length>=8&&parts.some(p=>['字幕节选','视频简介','视频文案','页面文本'].includes(p.type)&&p.text.includes(r.body))))hits.push(name)
   }
   if(hits.length!==1)return {bonus:0,text:ref+' 原文缺失、版本不唯一或未逐字匹配。'}
   links.push(hits[0])
  }
  return {links}
}
function clipVersion(rows,clips){
 const refs=[...new Set(rows.filter(r=>r.side!=='待核'&&/^src_[a-f0-9]{24}$/.test(r.ref)).map(r=>r.ref))].sort()
 if(!refs.length)return null
 const result=matchClips({rows},refs,clips)
 if(!result.links)throw Error(result.text)
 return crypto.createHash('sha256').update(JSON.stringify(result.links)).digest('hex')
}
function beliefBook(root,owner,preset='qq-girlfriend'){
 const check=(yes,msg)=>{if(!yes)throw Error(msg)}
 const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')
 check(path.isAbsolute(root)&&fs.lstatSync(root).isDirectory(),'需要独立研究目录')
 check(/^\d{5,15}$/.test(String(owner))&&typeof preset==='string'&&preset.trim(),'主人或角色参数错误')
 const scope=hash([String(owner),preset,fs.realpathSync(root)])
 const dir=path.join(root,'.qq-views-'+scope.slice(0,24))
 function safeRead(file,max=65536){
  const st=fs.lstatSync(file)
  check(st.isFile()&&st.nlink===1&&st.size<=max,'无效文件')
  return fs.readFileSync(file,'utf8')
 }
 function valid(id){check(/^[a-z][a-z0-9_-]{0,39}$/.test(id),'专题代号无效')}
 function current(id){
  valid(id)
  return localStudy(root,false,plans=>plans.find(p=>p.file===id+'.md'),id+'.md')
 }
 const auditDir=path.join(root,'.qq-audit-'+scope.slice(0,24))
 function entries(folder,id){
  if(!fs.existsSync(folder))return []
  check(fs.lstatSync(folder).isDirectory(),'记录目录异常')
  return fs.readdirSync(folder).filter(x=>x.startsWith(id+'.')&&x.endsWith('.json')).sort()
 }
 function receipt(e){
  return e.action==='撤回'?JSON.stringify(e):e.digest
 }
 function read(id){return checkedRead(id,false)}
 function checkedRead(id,recover){
  valid(id)
  const seq=entries(dir,id),receipts=new Set(entries(auditDir,id))
  check(seq.length<=1000,'请归档历史')
  const events=[]
  for(const [i,f] of seq.entries()){
   check(f===id+'.'+String(i+1).padStart(6,'0')+'.json','版本缺失')
   const e=JSON.parse(safeRead(path.join(dir,f)))
   const {digest,...fields}=e
   check(e.scope===scope&&e.id===id&&e.rev===i+1&&e.parent===(events.at(-1)?.digest??null)&&hash(fields)===digest,'记录校验失败')
   if(e.audited===1){
    check(receipts.delete(f)&&safeRead(path.join(auditDir,f))===receipt(e),'审计副本校验失败')
   }
   events.push(e)
  }
  if(recover){
   const rev=events.length+1,f=id+'.'+String(rev).padStart(6,'0')+'.json'
   check(receipts.size===1&&receipts.has(f)&&events.at(-1)?.action==='确认','仅可恢复缺失的末尾撤回记录')
   const data=safeRead(path.join(auditDir,f))
   check(data.startsWith('{'),'仅可恢复撤回记录')
   const {digest,...e}=JSON.parse(data)
   check(e.id===id&&e.scope===scope&&e.rev===rev&&e.parent===events.at(-1).digest&&e.action==='撤回'&&e.audited===1&&digest===hash(e),'撤回副本校验失败')
   publish(dir,f,data)
   return read(id).at(-1).rev
  }
  check(!receipts.size,'历史与审计副本不一致')
  return events
 }
 function publish(folder,file,data){
  // The exclusive receipt reserves the revision. Incomplete files always fail validation.
  fs.writeFileSync(path.join(folder,file),data,{flag:'wx',mode:0o600,flush:true})
  if(process.platform==='linux'){
   const fd=fs.openSync(folder,'r')
   try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  }
 }
 function snapshot(rows){
  return rows.filter(r=>r.side!=='待核').map(({ref,side,body})=>({ref,side,key:hash([ref,side,body])}))
 }
 function changes(id){
  const last=read(id).at(-1),source=current(id)
  if(last?.action!=='确认'||!source)return null
  if(!last.evidence)return {legacy:true}
  const now=snapshot(source.rows)
  const diff=(a,b)=>a.filter(x=>!b.some(y=>y.key===x.key)).map(({ref,side})=>({ref,side}))
  return {added:diff(now,last.evidence),removed:diff(last.evidence,now)}
 }
 function plan(id){
  const prior=read(id).at(-1)
  if(prior?.action==='确认'){
   const source=current(id)
   if(source?.semantic.verdict==='P'&&source.name===prior.source){
    return '疑似冲突，请对照来源 '+source.semantic.refs.join('、')+'。'+(prior.review?.decision==='保留分歧'?'已人工保留分歧。':'需在本地重新审核。')
   }
  }
  const delta=changes(id)
  if(!delta)return '缺少有效观点或材料。'
  if(delta.legacy)return '旧记录没有证据快照，需重新审核。'
  const show=a=>a.slice(0,6).map(x=>x.side+' '+x.ref).join('、')||'无'
  const counter=delta.added.filter(x=>x.side==='反例')
  const next=counter.length?'优先核对 '+counter[0].ref+' 的样本和条件，检验旧观点在哪些条件下失效。':delta.removed.length?'核查移除原因，评估剩余证据是否足够。':delta.added.length?'检查新增来源是否独立，主动寻找反例。':'已标注证据未变，请检查题目、待核项或材料顺序。'
  return ['新增 '+delta.added.length+' 条 '+show(delta.added),'移除 '+delta.removed.length+' 条 '+show(delta.removed),next].join('\n')
 }
 function inspect(name){
  const match=/^([a-z][a-z0-9_-]{0,39})-[a-f0-9]{24}\.md$/.exec(name)
  check(match,'候选文件名不正确')
  const id=match[1],folder=path.join(root,'观点候选')
  check(fs.lstatSync(folder).isDirectory(),'候选目录无效')
  const source=current(id)
  check(source,'找不到原材料')
  const md=safeRead(path.join(folder,name)),lines=md.trimEnd().split('\n\n')
  check(lines[0]==='# '+source.title.slice(2)&&lines[1]?.startsWith('待人工审阅 · ')&&lines[2]==='## 暂定判断'&&lines[4]==='## 短文草稿'&&lines[6]==='## 材料摘录','候选被退回或格式有误')
  check(lines.at(-1)==='材料版本 '+source.name+'。不自动写入人格或发布。','材料已经变化，需重新起草')
  const start=lines.indexOf('## 局限')
  check(start>=9&&start<=13&&lines.length===start+8&&lines[start+2]==='## 检验方法'&&lines[start+4]==='## 同模型第二轮复核','候选章节异常')
  const encode=x=>x.replace(/[\\`*_!\[\]<>#|~$&]/g,c=>'&#'+c.codePointAt(0)+';')
  const rows=source.rows.filter(r=>r.side!=='待核')
  const used=[]
  for(const line of lines.slice(7,start)){
   const found=rows.find(r=>{
    const prefix='- '+encode(r.ref)+' · '
    return line.startsWith(prefix)&&line.slice(prefix.length).length>=4&&encode(r.body).includes(line.slice(prefix.length))
   })
   check(found,'来源无法核对');used.push(found)
  }
  check(new Set(used.map(r=>r.ref)).size>=2&&rows.every(r=>used.some(x=>x.side===r.side)),'缺少不同来源或反例')
  const claim=lines[3],limit=lines[start+1]
  for(const x of [claim,limit])check(x.length>=4&&x.length<=500&&!/[\r\n\u0000-\u001f\u202e]|https?:/iu.test(x),'候选内容不适合展示')
  const parent=read(id).at(-1)?.digest??null
  const bound=/^对照历史第(\d+)版〔([a-f0-9]{64})〕/.exec(lines[start+5])
  if(bound)check(bound[2]===parent,'复核基线已变化')
  const version=clipVersion(rows,process.env.DSH_QQ_CLIPS_DIR)
  if(version)check(lines[1].endsWith(' · 摘录版本 '+version),'摘录版本变化或旧稿未绑定，请重新起草')
  const review=source.semantic
  if(review.scoped)check(review.refs?.every(ref=>used.some(x=>x.ref===ref)),'须逐项引用范围核对涉及的有效来源')
  return {id,claim,limit,review,clipVersion:version,evidence:snapshot(rows),refs:[...new Set(used.map(r=>r.ref))],source:source.name,name,parent,token:hash([md,scope,parent,source.name,review]).slice(0,20),md}
 }
 function append(id,fields,parent,reason){
  check(typeof reason==='string'&&reason.trim().length>=4&&reason.length<=120&&!/[\r\n\u0000-\u001f]|https?:/iu.test(reason),'请提供4到120字的非敏感理由')
  if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700})
  const events=read(id)
  check((events.at(-1)?.digest??null)===parent,'历史已更新，请重新审核')
  const rev=events.length+1
  check(rev<=1000,'历史已满')
  const entry={id,scope,rev,parent,reason,at:new Date().toISOString(),...fields}
  entry.audited=1
  const record={...entry,digest:hash(entry)},file=id+'.'+String(rev).padStart(6,'0')+'.json'
  if(!fs.existsSync(auditDir))fs.mkdirSync(auditDir,{mode:0o700})
  check(fs.lstatSync(auditDir).isDirectory(),'审计目录异常')
  publish(auditDir,file,receipt(record))
  publish(dir,file,JSON.stringify(record))
  return rev
 }
 function accept(name,token,reason,decision){
  const {id,md,parent,token:expected,...item}=inspect(name)
  check(token===expected,'审核码失效，请重读候选')
  if(item.review.scoped&&item.review.verdict!=='P'){
   check(item.review.verdict==='N'&&decision==='已核范围','需核对实体、日期和更正链，使用 accept-scoped')
   item.review={...item.review,decision}
  }
  if(item.review.verdict==='P'){
   check(decision==='保留分歧','疑似冲突待核，请核查来源并明确保留分歧，或修订材料重新起草')
   item.review={...item.review,decision}
  }
  const last=read(id).at(-1)
  check(last?.candidateHash!==hash(md)||(item.review.verdict==='P'&&last.review?.decision!=='保留分歧'),'该判断已生效')
  return append(id,{action:'确认',...item,candidateHash:hash(md)},parent,reason)
 }
 function withdraw(id,rev,reason){
  const last=read(id).at(-1)
  check(last?.action==='确认'&&last.rev===Number(rev),'当前版本不匹配')
  return append(id,{action:'撤回'},last.digest,reason)
 }
 function report(id,history=false,clips=process.env.DSH_QQ_CLIPS_DIR){
  const events=read(id),last=events.at(-1)
  if(!last)return '暂无确认记录。'
  const describe=e=>'第'+e.rev+'版 '+e.at.slice(0,10)+' '+e.action+(e.restoredFrom?'（恢复自第'+e.restoredFrom+'版）':'')+(e.claim?' '+e.claim:'')+'（'+e.reason+'）'
  if(history)return '历史记录，不代表当前判断。\n'+events.slice(-3).map(describe).join('\n')
  if(last.action==='撤回')return '第'+last.rev+'版已撤回，暂无当前判断。'
  const source=current(id)
  if(source?.name!==last.source)return '原材料已变化或缺失，第'+last.rev+'版待复核。'
  const rating=assess(id,clips,last,source)
  const scopeNote=source.semantic.verdict==='N'?'；'+source.semantic.reason:''
  const warning=rating.divided&&!rating.label.includes('正反')?'；正反材料并存，保留分歧':''
  if(rating.hold)return rating.label+warning+'，暂停展示，待复核。'
  return rating.label+warning+scopeNote+'。人工确认的暂定观点，非事实认证。\n'+describe(last)+'\n局限：'+last.limit+'\n来源代号：'+last.refs.join('、')
 }
 function restore(id,target,head,reason){
  const events=read(id),old=events[Number(target)-1],last=events.at(-1)
  check(last&&last.rev===Number(head)&&old?.action==='确认'&&old.rev<last.rev,'版本不匹配')
  check(current(id)?.name===old.source,'请先恢复对应材料并核对')
  const {claim,limit,refs,source,name,candidateHash,evidence}=old
  if(old.refs.some(r=>/^src_[a-f0-9]{24}$/.test(r)))check(old.clipVersion,'旧记录未绑定摘录版本，请重新起草审核')
  if(old.clipVersion)check(clipVersion(current(id).rows,process.env.DSH_QQ_CLIPS_DIR)===old.clipVersion,'摘录版本不匹配')
  check(current(id).semantic.verdict!=='P'||old.review?.decision==='保留分歧','旧版冲突未复核')
  return append(id,{action:'确认',review:old.review,clipVersion:old.clipVersion,restoredFrom:old.rev,claim,limit,refs,source,name,candidateHash,evidence},last.digest,reason)
 }
 function trace(id,clips,source=current(id)){
  const last=read(id).at(-1)
  if(!last||last.action!=='确认'||last.source!==source?.name)return {bonus:0,text:'暂无匹配当前材料的已确认观点。'}
  const refs=last.refs.filter(r=>/^src_[a-f0-9]{24}$/.test(r))
  const result=matchClips(source,refs,clips)
  if(!result.links)return result
  const links=result.links
  if(refs.length&&!last.clipVersion)return {bonus:0,text:'旧记录未绑定摘录版本，请重新起草审核。'}
  if(last.clipVersion){
   try{if(clipVersion(source.rows,clips)!==last.clipVersion)return {bonus:0,text:'摘录版本变化，需重新审核。'}}
   catch{return {bonus:0,text:'无法确认摘录版本，请重新审核。'}}
  }
  const missed=new Set(source.rows.filter(r=>r.side==='反例'&&!refs.includes(r.ref)).map(r=>r.ref))
  const matched=refs.length===last.refs.length&&refs.length>=2
  const bonus=matched&&!missed.size&&source.semantic?.verdict!=='P'&&!source.semantic?.scoped?1:0
  return {bonus,matched,missed:missed.size,text:[...(missed.size?['遗漏反例 '+missed.size+' 个来源，取消加分，请重新审核。']:[]),'第'+last.rev+'版 · 可追溯 '+refs.length+'/'+last.refs.length+'，仅核对文字。',...links].join('\n')}
 }
 function assess(id,clips,last,source){
  if(source.semantic.scoped&&source.semantic.verdict!=='P'&&last.review?.decision!=='已核范围')return {hold:true,label:'范围未经确认',grade:'暂停',ratio:'待核'}
  if(source.semantic.verdict==='P'&&last.review?.decision!=='保留分歧')return {hold:true,label:'疑似冲突未复核',grade:'暂停',ratio:'待核'}
  const audit=trace(id,clips,source)
  const needsClips=last.refs.some(r=>/^src_[a-f0-9]{24}$/.test(r))
  const covered=new Set(last.refs)
  const rows=source.rows.filter(r=>r.side!=='待核')
  const total=new Set(rows.map(r=>r.ref)).size
  const missed=rows.some(r=>r.side==='反例'&&!covered.has(r.ref))
  const divided=source.no>0&&source.yes>0
  const hold=missed||(needsClips&&!audit.matched)
  const label=missed?'反例未覆盖，取消加分':hold?'出处缺失、未核全或有歧义':!audit.matched?'仅人工审核，未核原文':divided?'正反并存，保留分歧':source.no?'仅反例，补查支持':'仅支持，主动找反例'
  const grade=hold?'暂停':!audit.matched?'未核':divided?'有争议':covered.size<total?'部分覆盖':'单向材料'
  if(source.semantic.verdict==='P')return {hold,label:label+'；疑似冲突，人工保留分歧',grade:hold?'暂停':'有争议',checked:audit.matched,ratio:covered.size+'/'+total,divided}
  return {hold,label,grade,checked:audit.matched,ratio:covered.size+'/'+total,divided}
 }
 function layers(id,clips,preferences=[]){
  const last=read(id).at(-1),source=current(id)
  const live=last?.action==='确认'&&last.source===source?.name
  const rating=live?assess(id,clips,last,source):null
  const visible=live&&!rating.hold
  const checked=rating?.checked
  const decision=live?rating.label+'；来源覆盖 '+rating.ratio+'；证据状态 '+rating.grade+(rating.divided?'；存在正反标注':''):'无当前判断'
  if(typeof preferences==='function')preferences=visible&&!source.semantic.scoped?preferences(last.claim):[]
  const pending=live&&source?.rows.filter(r=>r.side==='待核').length||0
  return ['事实层（本地记录） '+(checked?'引用文字全部匹配，真实性未定':'没有完整文字核对'),
   '证据判断 '+decision+(live&&source.semantic.verdict==='N'?'；'+source.semantic.reason:''),
   '观点层 '+(visible?last.claim:live?'暂停展示，待复核':last?.action==='撤回'?'已撤回':last?'材料变化，暂停使用':'暂无确认'),
   '猜测层 待核 '+pending+' 条，不计为证据',
   '偏好层 '+(visible&&preferences.length?preferences.join('、'):'无匹配自述')].join('\n')
 }
 return {scopeReview:id=>current(id)?.semantic??null,recoverWithdrawal:id=>checkedRead(id,true),layers,trace,inspect,accept,withdraw,read,report,restore,changes,plan}
}
// END embedded
export {clipVersion,beliefBook,plainViewReply}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [root,op,id,arg,reason]=process.argv.slice(2)
 try{
  const api=beliefBook(root,process.env.DSH_VIEW_OWNER,process.env.DSH_VIEW_PRESET||'qq-girlfriend')
  if(op==='scope'){const s=api.scopeReview(id);console.log(JSON.stringify(s,null,2))}
  else if(op==='review'){const r=api.inspect(id);console.log(r.md+'\n材料复核 '+JSON.stringify(r.review)+'\n审核码 '+r.token)}
  else if(op==='accept-scoped')console.log('确认版本',api.accept(id,arg,reason,'已核范围'))
  else if(op==='accept-disputed')console.log('确认版本',api.accept(id,arg,reason,'保留分歧'))
  else if(op==='accept')console.log('确认版本',api.accept(id,arg,reason))
  else if(op==='layers')console.log(api.layers(id,process.env.DSH_QQ_CLIPS_DIR))
  else if(op==='recover-withdrawal')console.log('已恢复撤回记录',api.recoverWithdrawal(id))
  else if(op==='trace')console.log(api.trace(id,process.env.DSH_QQ_CLIPS_DIR).text)
  else if(op==='plan')console.log(api.plan(id))
  else if(op==='restore')console.log('恢复记录版本',api.restore(id,arg,reason,process.argv[7]))
  else if(op==='withdraw')console.log('撤回记录版本',api.withdraw(id,arg,reason))
  else if(op==='show'||op==='history')console.log(api.report(id,op==='history'))
  else throw Error('支持 plan、restore、review、accept、withdraw、show、history')
 }catch(e){console.error(e.message);process.exitCode=1}
}
