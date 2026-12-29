import {DatabaseSync} from 'node:sqlite'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createInterface} from 'node:readline/promises'
const ui=createInterface({input:process.stdin,output:process.stdout})
try{
  const profile=process.argv[2]||'tui'
  const file=resolve(process.env.SOUL_DB||join(process.env.DSH_HOME||join(homedir(),'.dsh'),'dsh-soul-bridge',profile,'evolve.sqlite'))
  if(!existsSync(file))throw Error('未发现数据库，请先在 DSH 执行 /mind on，或设置 SOUL_DB')
  const db=new DatabaseSync(file,{readOnly:true})
  const rows=db.prepare("SELECT id,cwd,data FROM mind_state WHERE profile=?").all(profile).filter(x=>JSON.parse(x.data).on)
  db.close()
  if(!rows.length)throw Error('请先在 DSH 开启 /mind on')
  rows.forEach(({cwd,data},i)=>console.log(i+1,cwd,JSON.parse(data).sources))
  const r=rows[Number(await ui.question('选择项目编号 > '))-1]
  if(!r)throw Error('未选择有效项目')
  const mode=await ui.question('1 运行一轮，2 持续运行，其他键退出 > ')
  ui.close()
  if(['1','2'].includes(mode)){
    console.log(process.env.SOUL_MODEL?'本机模型 '+process.env.SOUL_MODEL:'规则模式，生成待核实提纲')
    const child=spawnSync(process.execPath,[join(import.meta.dirname,'guard.mjs'),file,r.id,...(mode==='2'?['--watch']:[])],{stdio:'inherit'})
    process.exitCode=child.status??1
  }
}catch(e){console.error(e.message);process.exitCode=1}
finally{ui.close()}
