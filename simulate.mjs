import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const owner='123456',preset='demo',day=86400000
const events=['文学','科学','经济'].map((topic,i)=>Array.from({length:90},(_,d)=>({
 at:Date.UTC(2026,0,1,1)+d*day,topic,second:['科学','经济','文学'][i],
 sign:d>=[30,36,25][i]&&d<[48,57,40][i]?-1:1,low:d>=[32,38,27][i]&&d<[48,57,40][i],secondSignal:d%[2,3,1][i]===0,paused:d>=60&&d<65,
 messages:['我正在做阅读计划','我喜欢旅行','我喜欢音乐',d<45?'我喜欢咖啡':'我不喜欢咖啡'],
 conflict:[0,2,4].map(n=>n===4&&(d===21||d===22)?d===22:(d+n+i)%5<2),restart:d%10===9||d===52
})))
async function run(dir,sequence,enabled,advisor=null){
 const load=file=>import(pathToFileURL(path.resolve(dir,file)).href)
 const {initiativeControl,inquiryTick,requestAdvice,goalTick,researchControl,writingList,mindCommand,researchPlan}=await load('goals.mjs')
 const {growthEngine}=await load('growth.mjs'),{ownerProfile}=await load('profile.mjs')
 const {roleStorage}=await load('package/src/roles.js')
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'life-')),notes=path.join(root,'材料')
 fs.mkdirSync(notes)
 const open=()=>new DatabaseSync(path.join(root,'profile.db'))
 let db=open(),s={},m={newQuestions:0,comparisons:0,actions:0,calls:0,advised:0,obsoleteAfterCorrection:0,messages:0,restarts:0,work:0,overBudgetDays:0,pausedViolations:0,lowInterestWork:0,conflictFirst:0,conflictDays:0,errors:0,staleWrites:0,writingDays:0,corrections:0,leaks:0},trajectory=[]
 try{
  let store=roleStorage(db)
  store.put(preset,{persona:'稳定身份',soulState:s})
  for(const [d,e] of sequence.entries()){
   const now=e.at,g=()=>growthEngine(s,owner,now)
   if(!d){
    g().ownerInput('开启人格成长')
    if(enabled)mindCommand(root,s,owner,'开启自主研究',now)
    if(initiativeControl)initiativeControl(root,s,owner,'开启自主提问',now)
   }
   g().signal(e.topic,e.sign)
   if(e.secondSignal)g().signal(e.second,1)
   const profile=ownerProfile(store,owner,preset,'private:'+owner,now)
   if(!d)profile.handle('开启用户认知')
   for(const line of e.messages){
    profile.handle(line);m.messages++
    const id=profile.handle('查看用户认知').match(/([a-f0-9]{8}) 候选/)?.[1]
    if(id)profile.handle('确认记忆 '+id)
   }
   if(d===45&&profile.hint('咖啡').includes('不喜欢'))m.corrections++
   if(ownerProfile(store,owner,'other','private:'+owner,now).hint()||growthEngine(s,'654321',now).enabled)m.leaks++
   for(const [j,name] of ['a','b','c'].entries()){
    const subject=j===2?e.second:e.topic
    if(j===2&&(d===21||d===22)){
     fs.writeFileSync(path.join(notes,'c.md'),'# '+subject+'研究c？\n支持 | x | 合成数据甲组上升\n'+(d===21?'支持 | y | 误记乙组上升':'反例 | y | 核对后乙组实际下降'))
     continue
    }
    const tag=e.conflict[j]?'反例':'支持'
    fs.writeFileSync(path.join(notes,name+'.md'),'# '+subject+'研究'+name+'？\n支持 | x | 甲组第'+d+'天表现提高\n'+tag+' | y | 乙组第'+d+'天观察结果')
   }
   if(d===60||d===65)researchControl(root,s,owner,(d===60?'暂停':'恢复')+'专题 a',now)
   const opts=()=>researchPlan(root,s,owner,now).options
   const primary=opts().find(x=>x.p.file==='a.md')
   if(d>=13&&d<=15&&primary){
    fs.mkdirSync(path.join(root,'持续研究'),{recursive:true})
    fs.writeFileSync(path.join(root,'持续研究',primary.p.name),'人工编辑保留')
   }
   let count=0,first
   for(let k=0;k<4;k++){
    if(d===52&&k===1)break
    const before=new Map((s.goalsV1?.jobs||[]).map(j=>[j.id,j.version]))
    try{
     const at=now+k*60000
     const advice=advisor?await requestAdvice(root,s,owner,rows=>{m.calls++;return advisor(rows)},at):null
     const outcome=goalTick(root,s,owner,at,advice)
     if(outcome.failed)m.errors++
     if(inquiryTick?.(root,s,owner,at)){
      const q=s.goalsV1.mind.inquiry
      assert.ok(q.actions.length<=2)
      const item=q.items.at(-1)
      m.actions++
      if(item.phase==='待检索')m.newQuestions++
      if(item.phase==='待核对分歧')m.comparisons++
     }
     if(outcome.advised)m.advised++
    }catch(err){if(err.message!=='Conflicting draft')throw err;m.errors++}
    for(const job of s.goalsV1?.jobs||[]){
     if(before.get(job.id)===job.version)continue
     const x=opts().find(o=>o.id===job.id)
     if(!x||x.job.version!==hashText(x.p.name))m.staleWrites++
     first??=job.status
     if(x.p.file==='a.md'&&e.paused)m.pausedViolations++
     if(x.p.file!=='c.md'&&e.low)m.lowInterestWork++
     count++;m.work++
    }
   }
   if(count>2)m.overBudgetDays++
   if(e.conflict.some(Boolean)){m.conflictDays++;if(first==='证据冲突')m.conflictFirst++}
   const list=writingList(root,s,owner,now+300000,preset)
   if(d===22&&list.some(item=>item.name.startsWith('c-')&&item.form!=='分歧对照'))m.obsoleteAfterCorrection++
   if(list.length)m.writingDays++
   trajectory.push([d,count,first||'-',g().bias(e.topic),list.map(x=>x.name[0])])
   if(e.restart){
    store.update(preset,{soulState:s},store.get(preset).revision)
    db.close();db=open();store=roleStorage(db)
    const saved=store.get(preset)
    assert.equal(saved.persona,'稳定身份')
    assert.deepEqual(saved.soulState,JSON.parse(JSON.stringify(s)));s=saved.soulState;m.restarts++
   }
  }
  assert.equal(m.obsoleteAfterCorrection+m.leaks+m.pausedViolations+m.staleWrites,0)
  assert.equal(m.corrections,1)
  if(enabled){assert.equal(m.overBudgetDays+m.lowInterestWork,0);assert.ok(m.work>90&&m.writingDays>50)}
  return {metrics:m,trajectory}
 }finally{db.close();fs.rmSync(root,{recursive:true,force:true})}
}
function hashText(t){return createHash('sha256').update(t).digest('hex')}
const results=[]
for(const seq of events){
 const old=await run(process.argv[2],seq,true)
 const current=await run(import.meta.dirname,seq,true)
 const mock=await run(import.meta.dirname,seq,true,rows=>({slot:rows.length-1,reason:'continuity'}))
 results.push({topic:seq[0].topic,inputs:hash(seq),old,current,mock})
}
console.log(JSON.stringify(results))
