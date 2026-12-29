import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
const root=import.meta.dirname
const sha=b=>createHash('sha256').update(b).digest('hex')
const manifest=JSON.parse(fs.readFileSync(join(root,'baseline.json'),'utf8'))
export function repair(dir=root){
  const fixes=[]
  for(const name of ['browser.mjs','cycle.mjs','run.mjs']){
    const file=join(dir,name),expected=manifest[name]
    if(fs.realpathSync(dir)!==dir)throw Error('非标准路径')
    let original
    if(fs.existsSync(file)){
      const st=fs.lstatSync(file)
      if(!st.isFile()||st.nlink!==1||st.size>200000)throw Error('异常文件')
      original=fs.readFileSync(file)
      if(sha(original)===expected.sha)continue
    }
    const buf=Buffer.from(expected.copy,'base64')
    if(sha(buf)!==expected.sha)throw Error('基线异常')
    const tmp=file+'.'+process.pid+'.mjs'
    fs.writeFileSync(tmp,buf,{flag:'wx'})
    try{
      if(spawnSync(process.execPath,['--check',tmp]).status!==0)throw Error('校验失败')
      if(original)fs.writeFileSync(file+'.'+Date.now()+'.bak',original,{flag:'wx',mode:0o600})
      fs.renameSync(tmp,file)
      fixes.push(name)
    }finally{fs.rmSync(tmp,{force:true})}
  }
  return fixes
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [file,id,flag]=process.argv.slice(2)
  if(!file||!/^[0-9a-f]{64}$/.test(id)||!fs.existsSync(file))throw Error('需要 /mind status 中的 database 和 id')
  do{
    const fixed=repair()
    if(fixed.length)console.log(new Date().toISOString(),'已恢复发行版本',fixed)
    const r=spawnSync(process.execPath,[join(root,'run.mjs'),resolve(file),id],{stdio:'inherit',timeout:150000,killSignal:'SIGKILL'})
    if(flag!=='--watch'){process.exitCode=r.status??1;break}
    if(r.status!==0)console.error('后台任务失败，稍后重试')
    await sleep(60000)
  }while(true)
}
