import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
const execute=promisify(execFile)
export async function ingest(dir,news,signal){
  if(!dir)throw Error('请先绑定 Obsidian 项目')
  const python=process.env.DSH_BRIDGE_PYTHON||(process.platform==='win32'?'python':'python3')
  const file=fileURLToPath(new URL('./bridge.py',import.meta.url))
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(path|home|systemroot|temp|tmp|userprofile|lang|ssl_cert_file|https_proxy|no_proxy)$/i.test(k)))
  try{
    const result=await execute(python,['-I','-X','utf8',file,dir,...(news?['--news']:[])],{env,windowsHide:true,timeout:180000,signal})
    return JSON.parse(result.stdout)
  }catch(e){throw Error('附件处理失败，请检查 Python、绑定路径和超时。错误码 '+String(e.code??'unknown'))}
}
