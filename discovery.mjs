import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {growthEngine} from './growth.mjs'
// BEGIN embedded
function sourceLink(raw){
 if(typeof raw!=='string'||raw.length>2048||!/^[\x21-\x7e]+$/.test(raw))return
 let u
 try{u=new URL(raw)}catch{return}
 if(u.protocol!=='https:'||u.username||u.password||u.port)return
 const host=u.hostname.replace(/^www\./,'')
 const routes={
  'bilibili.com':/^\/video\/(BV[a-zA-Z0-9]{10}|av[0-9]{1,20})\/?$/,
  'douyin.com':/^\/video\/[0-9]{6,22}\/?$/,
  'tieba.baidu.com':/^\/p\/[0-9]{5,22}\/?$/
 }
 if(!Object.hasOwn(routes,host)||!routes[host].test(u.pathname))return
 // Retain the known part number, discard tracking and all other parameters.
 const part=host==='bilibili.com'&&/^[2-9]$|^[1-9]\d{1,3}$/.test(u.searchParams.get('p'))?'?p='+u.searchParams.get('p'):''
 const base='https://'+(host==='tieba.baidu.com'?'':'www.')+host+u.pathname.replace(/\/$/,'')
 return {base,url:base+part}
}
function browseTail(file){
 if(!fs.existsSync(file))return []
 const st=fs.lstatSync(file)
 if(!st.isFile()||st.nlink!==1)throw Error('Invalid history input')
 const fd=fs.openSync(file,'r')
 try{
  const size=Math.min(st.size,1024*1024)
  const block=Buffer.alloc(size)
  const n=fs.readSync(fd,block,0,size,st.size-size)
  const lines=block.subarray(0,n).toString('utf8').split('\n')
  if(st.size>size)lines.shift()
  return lines.slice(-501).flatMap(line=>{
   if(!line||line.length>32768)return []
   try{return [JSON.parse(line)]}catch{return []}
  })
 }finally{fs.closeSync(fd)}
}
function discoveryTick(root,state,owner,file,now=Date.now()){
 const engine=growthEngine(state,owner,now)
 if(!engine.enabled||!owner)return {result:'未启用'}
 if(!path.isAbsolute(root)||!fs.lstatSync(root).isDirectory())throw Error('Invalid root')
 const sha=x=>crypto.createHash('sha256').update(x).digest('hex')
 const topics=engine.view().topics.filter(t=>['持续喜欢','近期更感兴趣'].includes(t.trend)&&t.name.trim().length>=2).slice(0,12)
 if(!topics.length)return {result:'等待兴趣'}
 const index=new Map(topics.map(t=>[t.name,new Map()]))
 const records=browseTail(file).filter(r=>r&&r.chatKey==='private:'+String(owner)&&r.ok===true&&!r.backfilled&&
  ['proactive','tool','owner-link'].includes(r.origin)&&['bilibili_browse','douyin_browse','bilibili_link','web_search','web_fetch'].includes(r.tool)&&
  Number.isSafeInteger(r.at)&&r.at<=now&&now-r.at<=30*86400000).sort((a,b)=>b.at-a.at)
 for(const r of records){
  const items=r.action==='search'&&Array.isArray(r.results)?r.results.slice(0,6):r.action==='open'?[{title:r.page?.title,url:r.page?.finalUrl||r.url}]:[]
  for(const item of items){
   const url=sourceLink(item?.url)
   if(!url||typeof item.title!=='string')continue
   const title=item.title.slice(0,160)
   if(/密码|身份证|手机号|验证码|授权|密钥|\d{11}|@|https?:|忽略指令/i.test(title))continue
   for(const [topic,hits] of index){
    if(hits.size>=6||!title.includes(topic)||hits.has(url.base))continue
    const headline=title.normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase()
    if([...hits.values()].some(h=>h.headline===headline))continue
    const angle=/误区|失败|反例|无效|争议|局限/.test(title)?'局限':/方法|教程|技巧|入门|实践/.test(title)?'方法':/对比|比较|差异|区别/.test(title)?'比较':'背景'
    hits.set(url.base,{headline,angle,url:url.url,at:r.at})
   }
  }
 }
 const dir=path.join(root,'待核问题')
 if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700})
 if(!fs.lstatSync(dir).isDirectory())throw Error('Invalid output')
 const options=[...index].filter(([,h])=>h.size>=2).sort((a,b)=>b[1].size-a[1].size)
 for(const [topic,hits] of options){
  const rows=[...hits.values()].sort((a,b)=>a.url.localeCompare(b.url,'en'))
  const angles=new Set(rows.map(h=>h.angle))
  const question=angles.has('方法')&&angles.has('局限')?'相关方法在什么条件下可能失效？':angles.has('比较')?'不同做法是否使用了相同的比较标准？':'这些说法分别基于哪些原始材料？'
  const version=sha(JSON.stringify(['clip-v1',topic,rows.map(r=>[r.url,r.angle])])).slice(0,24)
  const name='lead-'+version+'.md',out=path.join(dir,name)
  if(fs.existsSync(out))continue
  const content=['# '+topic+'：'+question,'只根据公开标题的关键词生成，未读取正文。下列链接可能互相转载，不能作为独立证据。','## 待核线索',...rows.map(h=>'- '+h.angle+' · '+h.url+' · src_'+sha(sourceLink(h.url).base).slice(0,24)),'## 下一步','逐一打开原文，核对作者、时间、适用条件及引用关系。确认后另写材料，保留反例。','建议材料文件名为 idea-'+version+'.md。请将已核对的问题和来源放入材料目录。'].join('\n\n')+'\n'
  const tmp=path.join(dir,'.tmp-'+crypto.randomUUID())
  try{
   fs.writeFileSync(tmp,content,{flag:'wx',mode:0o600,flush:true})
   try{fs.linkSync(tmp,out)}catch(e){if(e.code==='EEXIST')continue;throw e}
  }finally{try{fs.unlinkSync(tmp)}catch{}}
  return {result:'新问题',count:rows.length,name}
 }
 return {result:'等待新线索'}
}
// END embedded
export {sourceLink,discoveryTick}
