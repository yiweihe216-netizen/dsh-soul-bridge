import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
const labels=['引用不符','格式不符','起草调用失败','复核调用失败','复核格式错误','模型退回','待人工审阅']
export function ledger(root){
 const owner=process.env.DSH_VIEW_OWNER,preset=process.env.DSH_VIEW_PRESET||'qq-girlfriend'
 if(!/^\d{5,15}$/.test(owner||'')||!preset.trim())throw Error('请配置复盘身份')
 if(!path.isAbsolute(root)||!fs.lstatSync(root).isDirectory())throw Error('研究目录异常')
 const key=crypto.createHash('sha256').update(JSON.stringify([owner,preset,fs.realpathSync(root)])).digest('hex')
 const dir=path.join(root,'.outcomes-'+key)
 if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700})
 if(!fs.lstatSync(dir).isDirectory())throw Error('复盘目录异常')
 function read(id){
  if(!/^[a-f0-9]{24}$/.test(id))throw Error('任务编号异常')
  const f=path.join(dir,id+'.json')
  if(!fs.existsSync(f))return []
  const st=fs.lstatSync(f)
  if(!st.isFile()||st.nlink!==1||st.size>8192)throw Error('复盘文件异常')
  const rows=JSON.parse(fs.readFileSync(f,'utf8'))
  if(!Array.isArray(rows)||rows.length>12||!rows.every(r=>labels.includes(r.result)&&['常规','逐字引用','严格字段'].includes(r.strategy)&&Number.isSafeInteger(r.at)))throw Error('复盘记录异常')
  return rows
 }
 function next(id,now=Date.now()){
  const rows=read(id),last=rows.at(-1)
  if(!rows.length&&fs.readdirSync(dir).length>=1000)throw Error("请归档复盘目录")
  if(last&&['起草调用失败','复核调用失败'].includes(last.result)){
   const pair=rows.at(-2)?.result===last.result
   if(now-last.at<(pair?3600000:900000))return {wait:true}
  }
  const recent=rows.filter(r=>now-r.at<86400000)
  if(recent.length>=3)return {wait:true}
  const prev=recent.filter(r=>!r.result.endsWith('调用失败')).at(-1)
  const strategy=prev?.result==='引用不符'?'逐字引用':prev?.result==='格式不符'?'严格字段':'常规'
  return {strategy}
 }
 function save(id,strategy,result,at=Date.now()){
  const rows=read(id)
  if(!labels.includes(result))throw Error('复盘分类异常')
  const f=path.join(dir,id+'.json'),tmp=f+'.'+crypto.randomUUID()
  if(!rows.length&&fs.readdirSync(dir).length>=1000)throw Error('请归档复盘目录')
  try{
   fs.writeFileSync(tmp,JSON.stringify([...rows,{at,strategy,result}].slice(-12)),{flag:'wx',mode:0o600,flush:true})
   fs.renameSync(tmp,f)
  }finally{try{fs.unlinkSync(tmp)}catch{}}
 }
 function report(){
  const out=[]
  for(const f of fs.readdirSync(dir).filter(n=>/^[a-f0-9]{24}\.json$/.test(n))){
   const id=f.slice(0,-5),rows=read(id)
   for(const [i,r] of rows.entries())out.push({任务:id,时间:new Date(r.at).toISOString(),前次:rows[i-1]?.result||'无',策略:r.strategy,结果:r.result})
  }
  return out.sort((a,b)=>b.时间.localeCompare(a.时间)).slice(0,30)
 }
 return {read,next,save,report}
}
