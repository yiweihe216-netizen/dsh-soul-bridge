import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {pathToFileURL} from 'node:url'

// BEGIN embedded
// Only compare aligned clauses within a single study file. Never infer world truth.
function compareStudyRows(rows){
 const unknown=(reason,pending=false)=>({verdict:'A',pending,reason})
 const evidence=rows.filter(r=>r.side!=='待核')
 if(evidence.length<2)return unknown('材料不足')
 if(evidence.length>64)return unknown('材料过多',true)
 const groups=new Map()
 let caution=false
 for(const r of evidence){
  let text=r.body.normalize('NFKC').trim().replace(/[。.]$/u,'')
  if(/可能|疑似|据说|未必|也许|或许|未知|尚不清楚|证据|是否|如果|无法|传闻|确认|待定|更正|修订|撤销|原定|原报|原稿|旧稿|改为|最终|后来|指令|[?？]/u.test(text)){caution=true;continue}
  text=text.replace(/^(?:据记录|据悉|现场称|公告称|通报称|报道称)[, ]?/u,'')
  const m=/^([\p{Script=Han}A-Za-z0-9]{2,24}?)(已经|已|尚未|并未|没有|并不|不|未)?(允许|准许|禁止|支持|获准|通过|启动|结束|开放|开门|关闭|闭园|停业|举行|取消|上升|增加|提高|下降|减少|降低)([\p{Script=Han}]{0,6})$/u.exec(text)
  if(!m)continue
  const [,subject,mod,verb,object]=m
  if(/不|未|无|没|否|将|曾|想|应|拟|预计|打算|建议|希望|要求|拒绝|取消|禁止|宣布|认为|表示|指出|决定|计划于/u.test(subject))continue
  if(object&&!['允许','准许','禁止','支持','获准'].includes(verb))continue
  const axes=[['允许 准许','禁止'],['开放 开门','关闭 闭园 停业'],['举行','取消'],['上升 增加 提高','下降 减少 降低']]
  const axis=axes.findIndex(pair=>pair.some(list=>list.split(' ').includes(verb)))
  const negative=!!mod&&!['已','已经'].includes(mod)
  if(negative&&axis>=0&&axes[axis][1].split(' ').includes(verb))continue
  const sign=negative||axis>=0&&axes[axis][1].split(' ').includes(verb)?-1:1
  const key=JSON.stringify([subject,axis<0?verb:axis,object])
  const prior=groups.get(key)
  if(prior&&prior.sign!==sign&&prior.ref!==r.ref){
   return {verdict:'P',pending:true,reason:'同一文字范围存在相反表述',refs:[prior.ref,r.ref]}
  }
  groups.set(key,{sign,ref:r.ref})
 }
 if(caution)return unknown('含不确定、转述修订或指令线索',true)
 return unknown('未确认语义关系')
}
// No wall-clock inference. A day is an exact civil date, an ID is file-local.
function scopedStudy(input){
 const rows=input.filter(r=>r.side!=='待核')
 const qualified=rows.some(r=>/[〔〕]|^更正\s+[A-Za-z0-9_-]+\s*[:：]/u.test(r.body))
 const unknown=reason=>({rows:input.map(r=>({...r,side:'待核'})),semantic:{verdict:'A',pending:true,reason,scoped:true,blocked:true}})
 const predicates=new Map()
 for(const [kind,positive,negative] of [
  ['开放',['开放','开门','对外开放','正常开放','照常开放'],['关闭','闭馆','闭园','停业','不开放','未开门','停止接待','不接待访客']],
  ['变动',['增加','上升','提高'],['下降','减少','降低']]
 ]){
  for(const word of positive)predicates.set(word,[kind,1])
  for(const word of negative)predicates.set(word,[kind,-1])
 }
 const strip=s=>s.trim().replace(/[。.]$/u,'').replace(/^(据报道|据公告|据通知|通报称|公告称|据记录|据悉|报道称)[，, ]*/u,'')
 if(!qualified){
  const prior=compareStudyRows(input)
  if(prior.verdict==='P'||rows.length!==2||prior.pending||rows[0].ref===rows[1].ref)return {rows:input,semantic:prior}
  const words=[...predicates.keys()].sort((a,b)=>b.length-a.length)
  const pairs=rows.map(r=>{
   const s=strip(r.body),word=words.find(w=>s.endsWith(w))
   if(!word)return null
   const prefix=s.slice(0,-word.length)
   if(!/^[\p{Script=Han}]{2,18}$/u.test(prefix)||/不|未|没有|无|拟|计划|预计|希望|应|将|想|传闻|假如|可能|仅|据说|尚|否|疑|或|待|约|传言|曾|取消|禁止|建议|拒绝|声称|宣布|认为|决定/u.test(prefix))return null
   return [prefix,...predicates.get(word)]
  })
  if(pairs.every(Boolean)&&pairs[0][0]===pairs[1][0]&&pairs[0][1]===pairs[1][1]){
   const opposed=pairs[0][2]!==pairs[1][2]
   return {rows:input,semantic:{verdict:opposed?'P':'N',pending:opposed,reason:opposed?'相同前缀下的反向措辞':'相同前缀下的同向措辞，仅文本可比',refs:rows.map(r=>r.ref)}}
  }
  return {rows:input,semantic:prior}
 }
 if(!rows.length||rows.length>64)return unknown('有效断言数量超限或不足')
 const seen=new Set(),active=new Map(),history=[]
 for(const r of rows){
  if(seen.has(r.ref))return unknown('来源代号重复')
  seen.add(r.ref)
  const correction=/^更正\s+([a-zA-Z0-9_-]{1,48})\s*[:：]\s*(.+)$/u.exec(r.body)
  const text=strip(correction?correction[2]:r.body)
  const m=/^([\p{Script=Han}A-Za-z0-9]{2,24})〔([A-Za-z0-9_-]{1,32})〕在(\d{4}-\d{2}-\d{2})([\p{Script=Han}]+)$/u.exec(text)
  if(!m||!predicates.has(m[4]))return unknown('实体、时间或谓词不明确')
  const [,name,id,date,word]=m
  const d=new Date(date+'T00:00:00Z')
  if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)return unknown('日期无效')
  const [axis,sign]=predicates.get(word)
  const key=JSON.stringify([id,date,axis])
  if(correction){
   const old=active.get(correction[1])
   if(!old||old.key!==key||old.name!==name)return unknown('更正目标失效或范围不一致')
   active.delete(correction[1]);history.push([correction[1],r.ref])
  }
  active.set(r.ref,{name,id,date,axis,key,sign})
 }
 const live=[...active.entries()]
 const facts=live.map(([ref,{id,date,axis,sign}])=>({ref,id,date,axis,sign}))
 const current=input.filter(r=>r.side==='待核'||active.has(r.ref))
 const result=(verdict,reason,refs)=>({rows:current,semantic:{scoped:true,verdict,reason,refs,pending:verdict!=='N',history,facts}})
 if(live.length<2)return result('A','只有一条有效断言',Array.from(active.keys()))
 let split=false,opposition
 for(let i=0;i<live.length;i++)for(let j=0;j<i;j++){
  const [ref,a]=live[i],[other,b]=live[j]
  if(a.id===b.id&&a.name!==b.name)return unknown('同一代号对应多个名称')
  if(a.axis!==b.axis)return unknown('不同谓词不可直接比较')
  if(a.key!==b.key)split=true
  else if(a.sign!==b.sign)opposition=[other,ref]
 }
 if(opposition)return result('P','同一实体同日出现反向表述',opposition)
 return result('N',split?'适用范围不同，不能相互佐证':'同一实体同日措辞一致，未核事实',Array.from(active.keys()))
}

function localStudy(root,write=false,select=null,only=null){
  if(!path.isAbsolute(root)||!fs.lstatSync(root).isDirectory())throw Error('请指定专用的绝对目录')
  const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
  const dir=path.join(root,'材料')
  if(!fs.lstatSync(dir).isDirectory())throw Error('需要材料目录')
  if(only!==null&&(write||typeof only!=='string'||!/^[a-z][a-z0-9_-]{0,39}\.md$/.test(only)))throw Error('单专题只读，需要有效文件名')
  const files=fs.readdirSync(dir).filter(f=>only===null?f.endsWith('.md'):f===only).sort()
  if(files.length>64)throw Error('最多 64 个专题')
  const plans=[]
  for(const file of files){
    if(!/^[a-z][a-z0-9_-]{0,39}\.md$/.test(file))throw Error('专题文件名须为英文小写代号')
    const src=path.join(dir,file),st=fs.lstatSync(src)
    if(!st.isFile()||st.size>32768||st.nlink!==1)throw Error('材料必须是独立普通文件且不超过 32 KiB')
    const lines=fs.readFileSync(src,'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
    const title=lines.shift()
    if(!/^# [\p{L}\p{N} ，、？?。]{2,80}$/u.test(title))throw Error(file+' 需要一行问题标题')
    const refs=new Map(),bodies=new Map(),original=[]
    for(const line of lines){
      const match=line.match(/^(支持|反例|待核)\s*\|\s*([a-zA-Z0-9_-]{1,48})\s*\|\s*(.{3,420})$/u)
      if(!match)throw Error(file+' 材料格式错误')
      const [,side,ref,body]=match
      const key=/[〔〕]|^更正\s/.test(body)?hash(body):hash(body.normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase())
      if(bodies.has(key)){
        if(bodies.get(key)!==side)throw Error(file+' 相同材料标注相反，请核对')
        continue
      }
      if(refs.has(ref)&&refs.get(ref)!==side)throw Error(file+' 同一来源标注不一致')
      refs.set(ref,side);bodies.set(key,side)
      original.push({side,ref,body})
    }
    const {rows,semantic}=scopedStudy(original)
    refs.clear()
    for(const r of rows)refs.set(r.ref,r.side)
    const count=s=>[...refs.values()].filter(x=>x===s).length
    const yes=count('支持'),no=count('反例'),unknown=count('待核')
    const conflict=yes>0&&no>0
    const status=semantic.scoped&&semantic.verdict==='P'?'证据冲突':semantic.scoped&&semantic.verdict==='A'?'材料不足':conflict?'证据冲突':yes+no<2?'材料不足':yes?'仅有支持':'仅有反例'
    const next=semantic.scoped?semantic.reason+'，请人工核对实体代号、日期及更正来源。':conflict?'比较样本、条件和时间，解释分歧':yes+no<2?'补充独立来源':yes?'主动寻找反例':'寻找支持材料'
    const version=hash(JSON.stringify(semantic.scoped?[title,original,"scope-v1"]: [title,rows])).slice(0,24)
    const name=file.slice(0,-3)+'-'+version+'.md'
    const quote=x=>x.replace(/[\\`*_!\[\]<>#|~$]/g,c=>'&#'+c.codePointAt(0)+';')
    const group=s=>rows.filter(r=>r.side===s).map(r=>'- '+r.ref+' · '+quote(r.body)).join('\n')||'暂无'
    const body=[title,'本地草稿 · 来源标签由录入者提供，未核实真实性。','判断依据为不同来源代号。支持 '+yes+'，反例 '+no+'，待核 '+unknown+'。','当前判断为'+status+'。下一步'+next+'。','## 支持材料',group('支持'),'## 反例',group('反例'),'## 待核实',group('待核'),conflict?'## 对照文章提纲\n1. 界定问题涉及的对象和条件。\n2. 对照上面两组材料，核对样本、时期及衡量指标。\n3. 提出一个能区分两种解释的检验，保留未解决的分歧。':'## 调查任务\n'+next+'，在此之前暂缓成文。'].join('\n\n')+'\n'
    plans.push({semantic,rows,title,file,name,status,next,yes,no,unknown,body})
  }
  if(select) return select(plans)
  if(write){
    const dest=path.join(root,'研究草稿')
    if(!fs.existsSync(dest))fs.mkdirSync(dest,{mode:0o700})
    if(!fs.lstatSync(dest).isDirectory())throw Error('输出目录异常')
    for(const item of plans){
      const target=path.join(dest,item.name)
      try{fs.writeFileSync(target,item.body,{flag:'wx',mode:0o600})}
      catch(e){
        if(e.code!=='EEXIST'||!fs.lstatSync(target).isFile()||fs.lstatSync(target).size!==Buffer.byteLength(item.body)||fs.readFileSync(target,'utf8')!==item.body)throw Error('草稿冲突，保留原文件')
      }
    }
  }
  return plans.map(({body,title,rows,...meta})=>meta).sort((a,b)=>Number(b.status==='证据冲突')-Number(a.status==='证据冲突'))
}
// END embedded
export {localStudy}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.table(localStudy(process.argv[2],true))
