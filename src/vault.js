import fs from 'node:fs'
import {join,isAbsolute,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {redact} from './util.js'
const hash=t=>createHash('sha256').update(t).digest('hex').slice(0,16)
const safe=t=>redact(t)===t&&!/PRIVATE KEY|\bBearer\s+\S+|(?:password|api[_-]?key|token|密码)["']?\s*[:=]/i.test(t)
const folders=['01 收件箱','02 交付','03 快照']
export function check(p,create=false){
  if(create){try{fs.mkdirSync(p,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}}
  const st=fs.lstatSync(p)
  if(!st.isDirectory()||st.isSymbolicLink()||fs.realpathSync(p)!==p)throw Error('目录已变化或包含链接')
  return p
}
export function read(p){
  const st=fs.lstatSync(p)
  if(!st.isFile()||st.nlink!==1||st.size>262144||fs.realpathSync(p)!==p)throw Error('非普通文件、链接或过大')
  return fs.readFileSync(p,'utf8')
}
export function save(dir,prefix,text){
  if(/!\[|<img|<iframe|<script/i.test(text))throw Error('请移除嵌入式媒体或脚本');if(!safe(text)||Buffer.byteLength(text)>262144)throw Error('疑似凭证或文档过大，未写入')
  const file=prefix+'-'+hash(text)+'.md',p=join(dir,file)
  try{fs.writeFileSync(p,text,{flag:'wx',mode:0o600});return {file,state:'created'}}
  catch(e){if(e.code!=='EEXIST')throw e}
  return {file,state:read(p)===text?'unchanged':'conflict'}
}
export function vault(db,identity,lab,profile){
  db.exec('CREATE TABLE IF NOT EXISTS bridge_vault(space TEXT PRIMARY KEY,root TEXT)')
  return function action(s,op,arg='',body=''){
    const cwd=s?.header?.cwd
    if(!cwd||s.header.origin==='subagent')throw Error('仅限主会话且需要项目目录')
    const id=hash(JSON.stringify([profile,cwd]))
    const lookup=()=>db.prepare('SELECT root FROM bridge_vault WHERE space=?').get(id)?.root
    if(op==='unbind'){db.prepare('DELETE FROM bridge_vault WHERE space=?').run(id);return {bound:false}}
    const bind=op==='bind'
    if(bind&&(!isAbsolute(arg)||resolve(arg)===resolve(arg,'..')))throw Error('请指定已存在的仓库绝对路径')
    const root=bind?fs.realpathSync(arg):lookup()
    if(!root&&op==='status')return {bound:false}
    if(!root)throw Error('先执行 /vault bind 绝对路径')
    const dir=check(join(check(join(check(root),'DSH'),bind),'P-'+id),bind)
    const paths=folders.map(f=>check(join(dir,f),bind))
    if(bind){
      const index='# 项目工作台 '+id+'\n\n- **01 收件箱** 放入允许检索的 Markdown 资料。\n- **02 交付** 保存助手提交的文档。\n- **03 快照** 保存目标、已确认经验与复盘摘要。按修改时间排序查看最新版本。\n\n运行 `/vault sync` 生成快照。手动修改后插件不会覆盖。\n'
      try{fs.writeFileSync(join(dir,'工作台.md'),index,{flag:'wx',mode:0o600})}catch(e){if(e.code!=='EEXIST')throw e}
      db.prepare('INSERT OR REPLACE INTO bridge_vault VALUES(?,?)').run(id,root)
    }
    if(bind||op==='status')return {bound:true,dir}
    if(op==='note'){
      if(!arg.trim()||arg.length>100||/[\r\n]/.test(arg)||!body.trim()||body.length>50000)throw Error('标题 1–100 字，正文 1–50000 字')
      const title=arg.replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,36)
      return save(paths[1],'文档-'+title,'# '+arg+'\n\n'+body+'\n')
    }
    if(op==='sync'||op==='preview'){
      const v=identity.status(s),r=lab.report(s)
      const list=a=>a.map(i=>'- '+i.id+' · '+i.body).join('\n')||'暂无'
      const text=['# 项目快照','[[DSH/P-'+id+'/工作台|工作台]]','## 进行中的目标',list(v.goals),'## 已确认经验',list(v.lessons),'## 生效流程',list(r.methods.filter(m=>m.active)),'## 最近十个观测回合','回合数 '+v.recent.turns+'，工具调用 '+v.recent.toolCalls+'，工具错误 '+v.recent.toolErrors+'，纠正信号 '+v.recent.correctionSignals,'## 最近复盘',r.last?new Date(r.last.at).toISOString():'尚未复盘'].join('\n\n')+'\n'
      return op==='preview'?{text,allowed:safe(text)}:save(paths[2],'项目快照',text)
    }
    if(op==='find'){
      if(arg.trim().length<2||arg.length>100)throw Error('检索词 2–100 字')
      const hits=[]
      let scanned=0,skipped=0,bytes=0
      for(const folder of paths.slice(0,2)){
        for(const file of fs.readdirSync(folder).sort()){
          if(file.startsWith('.')||!file.endsWith('.md'))continue
          if(scanned>=200||bytes>=8000000||hits.length>=6)return {hits,skipped,scanned,truncated:true,untrusted:true}
          scanned++
          try{
            const t=read(join(folder,file))
            bytes+=Buffer.byteLength(t)
            if(!safe(file+'\n'+t)){skipped++;continue}
            const i=t.toLowerCase().indexOf(arg.toLowerCase())
            if(i>=0)hits.push({folder:folders[paths.indexOf(folder)],file,excerpt:t.slice(Math.max(0,i-120),i+280)})
          }catch{skipped++}
        }
      }
      return {hits,skipped,scanned,truncated:false,untrusted:true}
    }
    throw Error('支持 bind/status/preview/sync/find/unbind')
  }
}
