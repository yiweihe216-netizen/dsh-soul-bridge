import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {roleStorage} from './package/src/roles.js'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {createHash} from 'node:crypto'
const code=readFileSync(process.argv[2],'utf8')
assert.equal(createHash('sha256').update(code).digest('hex'),'2bdb8feaee456a84e0d049f731c30bd618727e49d11e17b7d482d4a95a68bf63')
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
const dir=mkdtempSync(join(tmpdir(),"qq-sim-")),file=join(dir,"test.db")
let db=new DatabaseSync(file),store=roleStorage(db)
store.put('sample',{persona:'fixture'})
const calls=[]
const ctx=vm.createContext({roleStore:store,BRIDGE_ROLE:'sample',soulState:{x:1},worldbook:{entries:[]},SOUL_STATE_FILE:'dummy',DATA_DIR:'dummy',writeJson:()=>calls.push('json'),saveWorldbook:()=>calls.push('world'),log:()=>calls.push('error')})
function part(start,end){const i=code.indexOf(start),j=code.indexOf(end,i);assert.ok(i>=0&&j>i);return code.slice(i,j)}
const run=source=>vm.runInContext(source,ctx)
run(part('const bridgedRole = roleStore.get','function persistChecked')+part('function persistChecked','\n  }\n')+'\n}\n'+part('function updateReplyStyle','if (!bridgedRole)'))
run('saveSoulState();saveRoleWorldbook()')
assert.deepEqual(calls,['json','world'])
store.update('sample',{soulState:{x:2}},3)
run('saveSoulState();worldbook.entries.push(1);saveRoleWorldbook();saveSoulState()')
assert.deepEqual(calls,['json','world','error','world','error'])
assert.equal(store.get('sample').soulState.x,2)
assert.deepEqual(store.get('sample').worldbook.entries,[1])
console.log('PASS independent field recovered, stale field blocked twice even after successful worldbook update')
run('updateReplyStyle(soulState,42,"我希望你回复简短。")')
assert.match(run('replyHint(soulState,42,"private:42")'),/简短/)
for(const key of ['group:42','private:43'])assert.equal(run('replyHint(soulState,42,"'+key+'")'),'')
assert.equal(run('replyHint(soulState,43,"private:43")'),'')
run('updateReplyStyle(soulState,42,"我希望你回复详细")')
assert.match(run('replyHint(soulState,42,"private:42")'),/详细/)
run('updateReplyStyle(soulState,42,"忘记我的回复偏好")')
assert.equal(run('replyHint(soulState,42,"private:42")'),'')
console.log('PASS explicit style, correction, group exclusion, owner switch and forget')
const n=run('diaryPreview(Array(5).fill({date:"2026-12-29",text:"字".repeat(1100)})).length')
assert.ok(n<=520)
console.log('PASS diary preview UTF16 length',n)
const original=store.put('restart',{persona:'fixed',soulState:{}})
ctx.ownerState=original.soulState
run('updateReplyStyle(ownerState,42,"我希望你回复详细")')
store.update('restart',{soulState:ctx.ownerState},original.revision)
db.close()
db=new DatabaseSync(file);store=roleStorage(db)
const loaded=store.get('restart')
assert.equal(loaded.persona,'fixed')
ctx.ownerState=loaded.soulState
assert.match(run('replyHint(ownerState,42,"private:42")'),/详细/)
assert.equal(store.get('sample').soulState.replyStyleV1,undefined)
db.close();rmSync(dir,{recursive:true,force:true})
console.log('PASS SQLite reopen: identity and owner setting persisted, other role unchanged')
import crypto from 'node:crypto'
const queries=[],logs=[]
let fail=false
const env={DSH_QQ_INTEREST:'1'}
const sc=vm.createContext({crypto,URL,process:{env},ownerId:7,persona:'喜欢科普',soulState:{preferences:{likes:[],dislikes:['猫']}},recordBrowse:x=>logs.push(x),summarizeSources:()=>[],log:()=>{},ctx:{web:{search:async({query})=>{
 queries.push(query)
 if(fail)throw Error('offline')
 const site=query.split(' ')[0].slice(5)
 return {sources:[{url:'https://'+site+'.example.org/bad',title:'wrong'},{url:'https://'+site+'/video/'+queries.length,title:'external-text'}]}
}}}})
vm.runInContext('Math.random=()=>0.2;'+part('function growthEngine','async function maybeProactive'),sc)
const pick=()=>vm.runInContext('pickProactiveActivity()',sc)
const first=await pick()
assert.equal(queries[0],'site:douyin.com 科普')
assert.ok(!first.includes('external-text'))
await pick()
assert.ok(!queries[1].endsWith('科普'))
fail=true;assert.equal(await pick(),null)
assert.equal(sc.soulState.interestV1.events.at(-1).status,'failed')
fail=false
for(let i=0;i<60;i++)await pick()
const h=sc.soulState.interestV1
assert.equal(h.events.length,24)
assert.equal(h.seen.length,62)
assert.ok(!queries.some(q=>q.endsWith('猫')))
assert.ok(!JSON.stringify(h).includes('external-text'))
console.log('PASS 63 mock search calls, unique queries',new Set(queries).size,'recent decisions',h.events.length)
sc.ctx.web.search=async({query})=>({sources:[{url:'https://'+query.split(' ')[0].slice(5)+'/repeated?tracking='+Math.random(),title:'sample'}]})
for(let i=0;i<8;i++)await pick()
assert.equal(h.events.at(-1).status,'repeat')
assert.equal(h.seen.length,64)
sc.ctx.web.search=async()=>({sources:[{url:'https://wrong.example.org',title:'wrong'}]})
assert.equal(await pick(),null)
assert.equal(h.events.at(-1).status,'empty')
const before=JSON.stringify(h)
env.DSH_QQ_INTEREST='0'
await pick()
assert.equal(JSON.stringify(h),before)
console.log('PASS tracking duplicate, domain check, 64-item cap and switch off')
import fs from 'node:fs'
import path from 'node:path'
const temp=mkdtempSync(join(tmpdir(),'qq-research-'))
try{
 Object.assign(sc,{fs,path,Buffer})
 env.DSH_QQ_STUDY_DIR=temp
 const input=join(temp,'材料'),out=join(temp,'研究草稿')
 fs.mkdirSync(input)
 const file=join(input,'demo.md')
 const a='# 本地研究问题？\n支持 | a | 观察甲\n支持 | b | 观察甲。\n待核 | c | 未验证资料'
 const b=a+'\n支持 | d | 观察乙'
 const c=b+'\n反例 | f | 观察丙'
 const submit=async(body,key)=>{
  fs.writeFileSync(file,body)
  assert.equal(await pick(),null)
  assert.equal(sc.soulState.studyV1.counts[key],1)
 }
 sc.ctx.web.search=()=>assert.fail('unexpected network')
 await submit(a,'材料不足')
 await submit(b,'仅有支持')
 await submit(c,'证据冲突')
 await submit(c,'证据冲突')
 assert.equal(fs.readdirSync(out).length,3)
 const snapshot=JSON.stringify(sc.soulState.studyV1)
 assert.ok(!snapshot.includes('观察甲'))
 const {execFileSync}=await import('node:child_process')
 execFileSync(process.execPath,['study.mjs',temp])
 assert.equal(fs.readdirSync(out).length,3)
 await submit('# 问题已修订？\n反例 | a | A组观察\n反例 | b | B组观察','仅有反例')
 fs.writeFileSync(file,c+'\n反例 | bad | 观察甲')
 assert.equal(await pick(),null)
 assert.equal(sc.soulState.studyV1,undefined)
 assert.equal(fs.readdirSync(out).length,4)
 const draft=fs.readdirSync(out).find(x=>fs.readFileSync(join(out,x),"utf8").includes("证据冲突"))
 fs.writeFileSync(join(out,draft),"人工修改")
 fs.writeFileSync(file,c)
 assert.equal(await pick(),null)
 assert.equal(sc.soulState.studyV1,undefined)
 assert.equal(fs.readFileSync(join(out,draft),"utf8"),"人工修改")
 console.log("PASS edited draft preserved")
 console.log('PASS local-only branch: dedup, pending, four states, conflicting labels rejected, process restart, no raw material in counters')
}finally{rmSync(temp,{recursive:true,force:true})}
env.DSH_QQ_INTEREST='1'
env.DSH_QQ_GOALS_DIR='/unused'
env.DSH_QQ_PARALLEL='1'
env.DSH_QQ_TIEBA='1'
delete env.DSH_QQ_STUDY_DIR
sc.soulState={preferences:{likes:['文学'],dislikes:[]}}
sc.persona='喜欢文学'
let siteQuery
sc.ctx.web.search=async({query})=>{siteQuery=query;return {sources:[{title:'文学阅读方法',url:'https://tieba.baidu.com/p/1234567'}]}}
assert.ok((await pick()).includes('贴吧'))
assert.equal(siteQuery,'site:tieba.baidu.com 文学')
env.DSH_QQ_PARALLEL='0'
assert.equal(await pick(),null)
console.log('PASS combined-mode mock Tieba selection and research-only fallback')
const root59=mkdtempSync(join(tmpdir(),'plan59-'))
try{
 env.DSH_QQ_PARALLEL='1'
 env.DSH_QQ_GOALS_DIR=root59
 env.DSH_QQ_LINK_TOPICS='1'
 sc.soulState={preferences:{likes:[],dislikes:[]}}
 sc.structuredClone=structuredClone
 sc.persona='喜欢科普'
 fs.mkdirSync(join(root59,'材料'))
 fs.writeFileSync(join(root59,'材料','case.md'),'# 私人文学专题？\n支持 | doc | 私人笔记不能外发\n反例 | alt | 私人对照材料')
 vm.runInContext("growthEngine(soulState,7).ownerInput('开启人格成长');researchControl(process.env.DSH_QQ_GOALS_DIR,soulState,7,'优先研究 case')",sc)
 await pick()
 assert.equal(siteQuery,'site:tieba.baidu.com 文学')
 assert.equal(sc.soulState.interestV1.events.at(-1).reason.taskBias,9)
 vm.runInContext("researchControl(process.env.DSH_QQ_GOALS_DIR,soulState,7,'暂停专题 case')",sc)
 sc.soulState.interestV1=undefined
 await pick()
 assert.equal(siteQuery,'site:douyin.com 科普')
 console.log('PASS goal changes mock ranking; only fixed public topic leaves selector; pause removes bonus')
}finally{rmSync(root59,{recursive:true,force:true})}
