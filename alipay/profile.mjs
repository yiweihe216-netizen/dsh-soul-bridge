import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {inspectPayment} from '../src/paycheck.js'
const state=inspectPayment()
if(!state.componentsDetected||!state.onPath)throw Error('请先检查官方组件和 PATH，并重启终端')
const root=resolve(process.env.DSH_HOME||join(homedir(),'.dsh'))
const cwd=join(root,'soulpay-work')
fs.mkdirSync(cwd,{recursive:true,mode:0o700})
if(fs.lstatSync(cwd).isSymbolicLink())throw Error('不使用链接目录')
const profile=join(root,'profiles','soulpay')
const exists=fs.existsSync(profile)
if(exists&&fs.lstatSync(profile).isSymbolicLink())throw Error('不使用链接配置')
function dsh(args,show=false){
  const win=process.platform==='win32'
  const r=spawnSync(win?'cmd.exe':'dsh',win?['/d','/c','dsh '+args.join(' ')]:args,{cwd,env:{...process.env,DSH_HOME:root},encoding:'utf8',stdio:show?'inherit':'pipe'})
  if(r.status!==0)throw Error('DSH 启动失败，请核对 DSH 版本和配置。不会覆盖已有 profile。')
  return r.stdout
}
const base=['--profile','soulpay']
const config=dsh([...base,...(exists?[]:['--from-default-profile','web']),'--dump-config'])
if(!config.includes('dsh-skill-filesystem')||/dsh-soul|soul-bridge/i.test(config))throw Error('配置缺少技能发现组件，或加载了记忆插件。请核对 soulpay 配置')
console.log('独立 DSH 配置检查通过。独立配置不提供系统级隔离，也不保证会话不留存。')
if(process.argv[2]==='--launch')dsh(base,true)
