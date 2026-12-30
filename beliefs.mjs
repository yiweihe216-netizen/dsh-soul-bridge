import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {localStudy} from './study.mjs'

// BEGIN embedded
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
  return localStudy(root,false,plans=>plans.find(p=>p.file===id+'.md'))
 }
 function read(id){
  valid(id)
  if(!fs.existsSync(dir))return []
  check(fs.lstatSync(dir).isDirectory(),'记录目录异常')
  const seq=fs.readdirSync(dir).filter(x=>x.startsWith(id+'.')&&x.endsWith('.json')).sort()
  check(seq.length<=1000,'请归档历史')
  const events=[]
  for(const [i,f] of seq.entries()){
   check(f===id+'.'+String(i+1).padStart(6,'0')+'.json','版本缺失')
   const e=JSON.parse(safeRead(path.join(dir,f)))
   const {digest,...fields}=e
   check(e.scope===scope&&e.id===id&&e.rev===i+1&&e.parent===(events.at(-1)?.digest??null)&&hash(fields)===digest,'记录校验失败')
   events.push(e)
  }
  return events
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
  return {id,claim,limit,evidence:snapshot(rows),refs:[...new Set(used.map(r=>r.ref))],source:source.name,name,parent,token:hash([md,scope,parent,source.name]).slice(0,20),md}
 }
 function append(id,fields,parent,reason){
  check(typeof reason==='string'&&reason.trim().length>=4&&reason.length<=120&&!/[\r\n\u0000-\u001f]|https?:/iu.test(reason),'请提供4到120字的非敏感理由')
  if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700})
  const events=read(id)
  check((events.at(-1)?.digest??null)===parent,'历史已更新，请重新审核')
  const rev=events.length+1
  check(rev<=1000,'历史已满')
  const entry={id,scope,rev,parent,reason,at:new Date().toISOString(),...fields}
  const tmp=path.join(dir,'.'+crypto.randomUUID())
  try{
   fs.writeFileSync(tmp,JSON.stringify({...entry,digest:hash(entry)}),{flag:'wx',mode:0o600,flush:true})
   fs.linkSync(tmp,path.join(dir,id+'.'+String(rev).padStart(6,'0')+'.json'))
  }finally{try{fs.unlinkSync(tmp)}catch{}}
  return rev
 }
 function accept(name,token,reason){
  const {id,md,parent,token:expected,...item}=inspect(name)
  check(token===expected,'审核码失效，请重读候选')
  const last=read(id).at(-1)
  check(last?.candidateHash!==hash(md),'该判断已生效')
  return append(id,{action:'确认',...item,candidateHash:hash(md)},parent,reason)
 }
 function withdraw(id,rev,reason){
  const last=read(id).at(-1)
  check(last?.action==='确认'&&last.rev===Number(rev),'当前版本不匹配')
  return append(id,{action:'撤回'},last.digest,reason)
 }
 function report(id,history=false){
  const events=read(id),last=events.at(-1)
  if(!last)return '暂无确认记录。'
  const describe=e=>'第'+e.rev+'版 '+e.at.slice(0,10)+' '+e.action+(e.restoredFrom?'（恢复自第'+e.restoredFrom+'版）':'')+(e.claim?' '+e.claim:'')+'（'+e.reason+'）'
  if(history)return '历史记录，不代表当前判断。\n'+events.slice(-3).map(describe).join('\n')
  if(last.action==='撤回')return '第'+last.rev+'版已撤回，暂无当前判断。'
  if(current(id)?.name!==last.source)return '原材料已变化或缺失，第'+last.rev+'版待复核。'
  return '人工确认的暂定观点，非事实认证。\n'+describe(last)+'\n局限：'+last.limit+'\n来源代号：'+last.refs.join('、')
 }
 function restore(id,target,head,reason){
  const events=read(id),old=events[Number(target)-1],last=events.at(-1)
  check(last&&last.rev===Number(head)&&old?.action==='确认'&&old.rev<last.rev,'版本不匹配')
  check(current(id)?.name===old.source,'请先恢复对应材料并核对')
  const {claim,limit,refs,source,name,candidateHash,evidence}=old
  return append(id,{action:'确认',restoredFrom:old.rev,claim,limit,refs,source,name,candidateHash,evidence},last.digest,reason)
 }
 return {inspect,accept,withdraw,read,report,restore,changes,plan}
}
// END embedded
export {beliefBook}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [root,op,id,arg,reason]=process.argv.slice(2)
 try{
  const api=beliefBook(root,process.env.DSH_VIEW_OWNER,process.env.DSH_VIEW_PRESET||'qq-girlfriend')
  if(op==='review'){const r=api.inspect(id);console.log(r.md+'\n审核码 '+r.token)}
  else if(op==='accept')console.log('确认版本',api.accept(id,arg,reason))
  else if(op==='plan')console.log(api.plan(id))
  else if(op==='restore')console.log('恢复记录版本',api.restore(id,arg,reason,process.argv[7]))
  else if(op==='withdraw')console.log('撤回记录版本',api.withdraw(id,arg,reason))
  else if(op==='show'||op==='history')console.log(api.report(id,op==='history'))
  else throw Error('支持 plan、restore、review、accept、withdraw、show、history')
 }catch(e){console.error(e.message);process.exitCode=1}
}
