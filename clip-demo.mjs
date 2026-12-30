import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {captureClip} from './clips.mjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'demo-'))
try{
 const save=()=>captureClip(dir,'demo','private:demo','https://www.bilibili.com/video/av123456',{subtitle:'虚构示例，阅读之后尝试复述，隔天检查记住了多少。',comments:['评论默认不保存']})
 const a=save()
 console.log('离线虚构示例，不代表链接内容。可用以下编号在笔记库搜索',a.ref)
 console.log(fs.readFileSync(path.join(dir,'未核摘录',a.name),'utf8'))
 console.log('重复打开新增文件数',Number(save().created))
}finally{fs.rmSync(dir,{recursive:true,force:true})}
