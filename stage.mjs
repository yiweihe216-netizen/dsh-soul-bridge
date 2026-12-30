import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const [src,dst]=process.argv.slice(2).map(p=>path.resolve(p))
if(!src||!dst||fs.existsSync(dst)||dst.startsWith(src+path.sep))throw Error('指定原版 QQ Bridge 目录和一个在其外部的全新目录')
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const manifest=JSON.parse(fs.readFileSync(new URL('./original.json',import.meta.url)))
for(const [file,expected] of Object.entries(manifest)){
 const p=path.join(src,file)
 if(!fs.lstatSync(p).isFile()||hash(p)!==expected)throw Error('原始文件版本不匹配 '+file)
}
fs.mkdirSync(dst,{mode:0o700})
try{
 for(const file of Object.keys(manifest)){
  if(file==='index.js')continue
  const out=path.join(dst,file)
  fs.mkdirSync(path.dirname(out),{recursive:true})
  fs.copyFileSync(path.join(src,file),out)
 }
 function extend(file,anchor,addition){
  const f=path.join(dst,file),s=fs.readFileSync(f,'utf8')
  if(s.split(anchor).length!==2)throw Error('unexpected media adapter '+file)
  fs.writeFileSync(f,s.replace(anchor,()=>anchor+'\n      '+addition))
  execFileSync(process.execPath,['--check',f])
 }
 extend('media.mjs','    title: v.title,', 'research:{subtitle:subtitleText,description:v.desc,comments:comments.slice(0,4).map(r=>r?.content?.message)},')
 extend('bilibili-browse.mjs','    bvid: info.bvid,','research:info.research,')
 extend('douyin-browser.mjs','      url: detail.url,', "research:{caption:detail.title,comments:(detail.comments||[]).filter(x=>x.includes(' ｜ ')).map(x=>x.split(' ｜ ')[1])},")
 const output=path.join(dst,'index.js')
 const run=(...args)=>execFileSync(process.execPath,args,{cwd:import.meta.dirname,stdio:'inherit',timeout:30000})
 run('adapt-qq.mjs',path.join(src,'index.js'),output)
 run('--check',output)
 run('check-adapter.mjs',output)
 run('replay.mjs',output)
 console.log('STAGED. No installation or deployment performed.')
}catch(e){console.error('Staging incomplete. Do not deploy.');throw e}
