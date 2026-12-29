import fs from 'node:fs'
import {join} from 'node:path'
export function fixture(env,n=6,reverse=[]){
  const {cmd,m,s}=env
  const dir=m.open(s).lib().root
  const terms=['峰谷电价','延迟回忆','夜间照明','海岸风力','电影构图','课程设计','时间管理','物价指数','餐饮服务']
  return terms.slice(0,n).map((q,i)=>{
    const file='z'+i+'.md',first='a'+i+'.md'
    fs.writeFileSync(join(dir,file),'# '+q+'\n概念与应用')
    fs.writeFileSync(join(dir,first),'# 目录\n另见'+q)
    const correct=reverse.includes(i)?first:file
    const r=cmd((i<3?'train ':'hold ')+q+' | '+correct)
    return {q,file,first,id:r.id}
  })
}
