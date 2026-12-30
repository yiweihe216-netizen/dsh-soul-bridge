import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import {pathToFileURL} from 'node:url'
const sha=x=>crypto.createHash('sha256').update(x).digest('hex')
const old="5787d2c17058d01d3f4080d4226c91cd089373751648bbed97af3a8b7614e926"
const studyHash="050231b801ce97741d2d4e01283bc234998100fd198e64436ff2adbdee667cd2"
const before="  if(seen.has(x.text))return false\n  seen.add(x.text);return true\n }).slice(0,3)"
const after=`  const key=x.source.split(' / ')[0]+' '+x.side+' '+x.text
  if(seen.has(key))return false
  seen.add(key);return true
 })
 // Preserve the strongest hit, then give its own topic a contrasting source.
 const first=results[0]
 if(first){
  const topic=first.source.split(' / ')[0]
  const other=results.findIndex(x=>x.side!==first.side&&x.source.startsWith(topic+' / '))
  if(other>=3)results.splice(2,0,...results.splice(other,1))
 }
 results.splice(3)`
function pinned(dir,name){
 const file=path.join(dir,name),s=fs.lstatSync(file)
 if(!s.isFile()||s.nlink!==1||s.size>65536)throw Error('SOURCE')
 return fs.readFileSync(file,'utf8')
}
async function probe(dir){
 const {recallNotes}=await import(pathToFileURL(path.join(dir,'routine.mjs')).href)
 const notes=path.join(dir,'材料')
 fs.mkdirSync(notes)
 fs.writeFileSync(path.join(notes,'demo.md'),'# 文学练习？\n支持 | a | 第一个观察\n支持 | b | 第二个观察\n支持 | c | 第三个观察\n反例 | d | 相反的观察\n待核 | e | 未核内容')
 const r=recallNotes(dir,'文学')
 return {opposing:r.includes('反例'),limit:r.split('demo.md').length===4,first:r.includes('第一个观察'),private:!r.includes('未核内容'),direct:recallNotes(dir,'相反').includes('相反的观察'),empty:recallNotes(dir,'数学')==='未找到可用材料。'}
}
export async function repair(src,dest,gate=()=>true){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dsh-probe-'))
 try{
  const current=pinned(src,'routine.mjs'),study=pinned(src,'study.mjs')
  if(sha(study)!==studyHash)return {status:'拒绝未知依赖'}
  const original=current.replace(after,before)
  if(sha(original)!==old||original.split(before).length!==2)return {status:'拒绝未知源码'}
  const fixed=original.replace(before,()=>after)
  if(current!==original&&current!==fixed)return {status:'拒绝未知源码'}
  async function check(name,code){
   const dir=path.join(tmp,name)
   fs.mkdirSync(dir)
   for(const [file,body] of [['routine.mjs',code],['study.mjs',study]])fs.writeFileSync(path.join(dir,file),body,{mode:0o600,flag:'wx'})
   return probe(dir)
  }
  const baseline=await check('baseline',original)
  if(baseline.opposing||Object.entries(baseline).some(([k,v])=>k!=='opposing'&&!v))return {status:'故障未准确复现'}
  const candidate=await check('candidate',fixed)
  const result={fault:'RECALL_MISSING_OPPOSITION',baseline,candidate,sha256:sha(fixed)}
  if(!Object.values(candidate).every(Boolean)||await gate()!==true)return {...result,status:'拒绝候选'}
  if(current===fixed)return {...result,status:'当前版本已修复'}
  if(!dest||fs.existsSync(dest))return {...result,status:'需全新候选目录'}
  fs.mkdirSync(dest,{mode:0o700})
  try{
   fs.writeFileSync(path.join(dest,'routine.mjs'),fixed,{flag:'wx',mode:0o600})
   if(sha(pinned(dest,'routine.mjs'))!==result.sha256)throw Error('COPY')
   return {...result,status:'已生成候选'}
  }catch(e){fs.rmSync(dest,{recursive:true,force:true});throw e}
 }catch{return {status:'诊断失败，未采用候选'}}
 finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const r=await repair(process.argv[2],process.argv[3])
 console.log(JSON.stringify(r,null,2))
 if(!['已生成候选','当前版本已修复'].includes(r.status))process.exitCode=1
}
