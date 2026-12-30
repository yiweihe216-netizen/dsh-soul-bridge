import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {pathToFileURL} from 'node:url'

// BEGIN embedded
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
    const refs=new Map(),bodies=new Map(),rows=[]
    for(const line of lines){
      const match=line.match(/^(支持|反例|待核)\s*\|\s*([a-zA-Z0-9_-]{1,48})\s*\|\s*(.{3,420})$/u)
      if(!match)throw Error(file+' 材料格式错误')
      const [,side,ref,body]=match
      const key=hash(body.normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase())
      if(bodies.has(key)){
        if(bodies.get(key)!==side)throw Error(file+' 相同材料标注相反，请核对')
        continue
      }
      if(refs.has(ref)&&refs.get(ref)!==side)throw Error(file+' 同一来源标注不一致')
      refs.set(ref,side);bodies.set(key,side)
      rows.push({side,ref,body})
    }
    const count=s=>[...refs.values()].filter(x=>x===s).length
    const yes=count('支持'),no=count('反例'),unknown=count('待核')
    const conflict=yes>0&&no>0
    const status=conflict?'证据冲突':yes+no<2?'材料不足':yes?'仅有支持':'仅有反例'
    const next=conflict?'比较样本、条件和时间，解释分歧':yes+no<2?'补充独立来源':yes?'主动寻找反例':'寻找支持材料'
    const version=hash(JSON.stringify([title,rows])).slice(0,24)
    const name=file.slice(0,-3)+'-'+version+'.md'
    const quote=x=>x.replace(/[\\`*_!\[\]<>#|~$]/g,c=>'&#'+c.codePointAt(0)+';')
    const group=s=>rows.filter(r=>r.side===s).map(r=>'- '+r.ref+' · '+quote(r.body)).join('\n')||'暂无'
    const body=[title,'本地草稿 · 来源标签由录入者提供，未核实真实性。','判断依据为不同来源代号。支持 '+yes+'，反例 '+no+'，待核 '+unknown+'。','当前判断为'+status+'。下一步'+next+'。','## 支持材料',group('支持'),'## 反例',group('反例'),'## 待核实',group('待核'),conflict?'## 对照文章提纲\n1. 界定问题涉及的对象和条件。\n2. 对照上面两组材料，核对样本、时期及衡量指标。\n3. 提出一个能区分两种解释的检验，保留未解决的分歧。':'## 调查任务\n'+next+'，在此之前暂缓成文。'].join('\n\n')+'\n'
    plans.push({rows,title,file,name,status,next,yes,no,unknown,body})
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
