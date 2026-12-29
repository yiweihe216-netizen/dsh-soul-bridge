import {createInterface} from 'node:readline/promises'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import fs from 'node:fs'
import {homedir} from 'node:os'
if(!process.stdin.isTTY)throw Error('需要交互终端')
console.log('选装支付宝官方体验组件。可能联网下载 CLI、PayGuard 安全进程、体验示例并修改多个已检测到的智能体和 PATH。')
console.log('请先备份配置。若只想使用 Soul Bridge 的模拟账本，现在直接退出。')
console.log('本程序不申请钱包、不提交订单、不自动授权。官方组件运行后不受模拟账本额度约束。')
const io=createInterface({input:process.stdin,output:process.stdout})
const confirm=await io.question('输入 INSTALL 安装，其他输入取消 > ')
io.close()
if(confirm!=='INSTALL')process.exit(0)
const dir=import.meta.dirname
const install=spawnSync(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm ci --ignore-scripts --no-fund --no-audit']:['ci','--ignore-scripts','--no-fund','--no-audit'],{cwd:dir,stdio:'inherit'})
if(install.status!==0)throw Error('依赖安装失败，未执行官方助手')
const moduleDir=join(dir,'node_modules','@alipay','agent-payment')
if(JSON.parse(fs.readFileSync(join(moduleDir,'package.json'),'utf8')).version!=='1.0.34')throw Error('版本不一致')
const result=spawnSync(process.execPath,[join(moduleDir,'dist','cli.js'),'install-experience'],{cwd:homedir(),stdio:'inherit'})
if(result.status!==0)console.error('官方安装未完整成功，检查输出。部分组件可能已安装。')
else console.log('请重启终端和 DSH 后再次检查。')
await import('./check.mjs')
process.exitCode=result.status??1
