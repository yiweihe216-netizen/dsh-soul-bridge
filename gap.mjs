import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import {researchPlan} from './goals.mjs'
import {sourceLink} from './discovery.mjs'
import {growthEngine} from './growth.mjs'
// BEGIN embedded
function gapPlan(root,state,owner,allow,now=Date.now()){
 const plan=researchPlan(root,state,owner,now)
 const m=plan?.book.mind,q=m?.inquiry
 if(!q?.enabled||m.paused||plan.book.paused)return []
 const topics=growthEngine(state,owner,now).view().topics.filter(t=>['持续喜欢','近期更感兴趣'].includes(t.trend))
 const allowed=new Set(String(allow||'').split(',').map(x=>x.trim()).filter(x=>/^[\p{Script=Han}A-Za-z]{2,16}$/u.test(x)))
 return q.items.flatMap(i=>{
  if(!allowed.has(i.topic)||!topics.some(t=>t.name===i.topic)||i.phase==='待检索'||i.ids.some(id=>plan.book.holds?.includes(id)))return []
  const matched=plan.options.filter(x=>x.p.title.slice(2).includes(i.topic))
  if(matched.some(x=>x.paused||x.stop))return []
  if(matched.some(x=>x.p.yes)&&matched.some(x=>x.p.no)&&i.phase!=='来源可能重复')return []
  const suffix=matched.some(x=>x.p.yes)?' 反例 局限':matched.some(x=>x.p.no)?' 支持证据 研究':' 原始资料 研究'
  const query=i.topic+suffix
  return [{topic:i.topic,query,key:plan.sha(JSON.stringify([query,i.stamp,matched.map(x=>x.p.name).sort()]))}]
 })
}
async function gapSearch(root,state,owner,allow,search,save,active,now=Date.now()){
 const m=state.goalsV1?.mind
 if(!m||now-(m.lastSearch??0)<86400000)return false
 const jobs=gapPlan(root,state,owner,allow,now)
 const job=jobs.find(j=>!m.lookups?.some(h=>h.key===j.key&&now-h.at<7*86400000))
 if(!job||!active())return false
 const entry={...job,at:now,urls:[],status:'已预留'}
 const prior=m.lookups,last=m.lastSearch
 m.lookups=[...(prior||[]).filter(h=>now-h.at<30*86400000),entry].slice(-30)
 m.lastSearch=now
 if(save()===false){m.lookups=prior;m.lastSearch=last;return false}
 let timer,urls=[]
 try{
  const result=await Promise.race([search({query:job.query,maxResults:6}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),12000)})])
  for(const item of (result?.sources||[]).slice(0,6)){
   const u=sourceLink(item?.url)
   if(!u||typeof item.title!=='string'||!item.title.includes(job.topic)||urls.includes(u.base))continue
   urls.push(u.base)
  }
 }catch{urls=null}finally{clearTimeout(timer)}
 if(!active()||state.goalsV1?.mind!==m||!gapPlan(root,state,owner,allow,now).some(j=>j.key===job.key))return false
 entry.urls=urls||[]
 entry.status=!urls?'调用失败':urls.length?'待核线索':'无匹配来源'
 if(save()===false){entry.urls=[];entry.status='已预留';return false}
 return true
}
function gapReport(root,state,owner,allow,now=Date.now()){
 const jobs=gapPlan(root,state,owner,allow,now)
 return jobs.slice(0,4).map(j=>{
  const last=state.goalsV1.mind.lookups?.findLast(h=>h.key===j.key&&now-h.at<30*86400000)
  return [j.query,last?.status||'未搜索',...(last?.urls||[]).slice(0,3)].join(' · ')
 }).join('\n')||'暂无符合公开主题清单的搜索计划。'
}
function readingReview(root,state,owner,allow,clips,now=Date.now()){
 if(!clips||!path.isAbsolute(clips)||!fs.lstatSync(clips).isDirectory())return []
 const jobs=gapPlan(root,state,owner,allow,now)
 if(!jobs.length)return []
 const dir=path.join(clips,'未核摘录')
 if(!fs.existsSync(dir)||!fs.lstatSync(dir).isDirectory())return []
 const names=fs.readdirSync(dir).sort().slice(0,500)
 const hash=x=>crypto.createHash('sha256').update(x).digest('hex').slice(0,24)
 const seen=new Set(),out=[]
 for(const job of jobs){
  const hit=state.goalsV1.mind.lookups?.findLast(h=>h.key===job.key&&h.at<=now&&now-h.at<30*86400000)
  for(const url of hit?.urls||[]){
   const ref='src_'+hash(url)
   for(const name of names.filter(n=>n.startsWith(ref+'-')&&/^src_[a-f0-9]{24}-[a-f0-9]{24}\.md$/.test(n))){
    const file=path.join(dir,name),st=fs.lstatSync(file)
    if(!st.isFile()||st.nlink!==1||st.size>32768)continue
    const lines=fs.readFileSync(file,'utf8').trimEnd().split('\n\n')
    const link=sourceLink(lines[1]?.slice(3))
    if(!link||link.base!==url||lines[0]!=='# 待核摘录 '+ref)continue
    const parts=[]
    for(let i=4;i<lines.length;i+=2){
     if(!lines[i].startsWith('## ')||!lines[i+1]?.startsWith('> '))break
     const text=lines[i+1].slice(2).replace(/&#(\d{1,3});/g,(_,n)=>String.fromCharCode(+n))
     parts.push({type:lines[i].slice(3),text})
    }
    if(name!==ref+'-'+hash(JSON.stringify([link.url,parts]))+'.md')continue
    for(const {text,type} of parts){
     if(!['字幕节选','视频简介','视频文案','页面文本'].includes(type))continue
     const line=text.split(/[。！？!?]/u).find(s=>s.includes(job.topic))
     if(!line)continue
     const key=hash(job.topic+line.normalize('NFKC').replace(/[\p{P}\s]/gu,'').toLowerCase())
     if(seen.has(key))continue
     seen.add(key)
     const cue=/局限|并非|失败|无效|不适用|反例|未必/.test(line)?'核查适用边界':/样本|研究|实验|统计/.test(line)?'核查研究方法':'核查原始出处'
     out.push({topic:job.topic,name,type,cue})
     if(out.length>=6)return out
     break
    }
   }
  }
 }
 return out
}
function readingText(rows){
 return rows.length?'未核线索，按关键词分流。\n'+rows.map(r=>[r.topic,r.type,r.cue,r.name].join(' · ')).join('\n'):'暂无匹配的本地摘录。'
}
// END embedded
export {readingReview,readingText,gapPlan,gapSearch,gapReport}
