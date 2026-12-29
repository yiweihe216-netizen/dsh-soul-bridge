import {prepare} from './belief-fixture.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {roleStorage} from './package/src/roles.js'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'qq-mock-'))
process.env.DSH_HOME=root
const goals=path.join(root,'research')
fs.mkdirSync(path.join(goals,'材料'),{recursive:true})
process.env.DSH_QQ_GOALS_DIR=goals
const source=path.join(goals,'材料','novel.md')
fs.writeFileSync(source,'# 文学有助于表达吗？\n支持 | demo | 虚构的正面体验')
const every=globalThis.setInterval
let tick
globalThis.setInterval=(fn,ms,...args)=>{if(ms===900000)tick=fn;return every(fn,ms,...args)}
const sockets=[],sent=[],prompts=[],hooks={},tasks=[]
globalThis.WebSocket=class{
 constructor(){this.handlers={};sockets.push(this)}
 addEventListener(k,fn){this.handlers[k]=fn}
 close(){}
}
globalThis.fetch=async(url,opts)=>{
 const {action,params}=JSON.parse(opts.body); if(action==='send_private_msg')sent.push(params)
 return Response.json({status:'ok',retcode:0,data:[]})
}
const db=new DatabaseSync(':memory:'),roles=roleStorage(db)
const noop=()=>()=>{}
const defs={},sections={}
const tools={getAll:()=>[],register:tool=>{defs[tool.name]=tool;return ()=>{}},guard:noop,restrict:noop}
const systemPrompt={section:s=>{sections[s.name]=s;return ()=>{}},context:noop,suppressRuntimeContext:noop}
const agent={id:'mock',ctx:{tools,systemPrompt,on:noop}}
const ctx={tools,systemPrompt,dshSoulBridge:{roles},web:{},on:(k,cb)=>{hooks[k]=cb},effect:fn=>tasks.push(fn()),sessionController:{events:async()=>({records:[]}),create:async()=>({sessionId:agent.id}),resolveAgent:async()=>({agent}),prompt:async req=>prompts.push(req),rename:async()=>{}}}
async function until(check,msg){for(let i=0;i<100;i++){if(check())return;await wait(50)}throw Error(msg)}
let status=1
try{
 const {apply}=await import(pathToFileURL(path.resolve(process.argv[2])))
 fs.writeFileSync(path.join(root,'onebot_test.json'),JSON.stringify({networks:{httpServers:[{host:'127.0.0.1',port:39998,accessToken:'fake'}],wsServers:[{host:'127.0.0.1',port:39999,path:'/',accessToken:'fake'}]}}))
 apply(ctx,{snowlumaConfigDir:root,ownerId:'123456',allowedUsers:['123456'],workspace:root,vaultDir:path.join(root,'vault'),messageBatchQuietMs:5,proactive:{enabled:false}})
 const deliver=(id,content='开启人格成长')=>sockets.at(-1).handlers.message({data:JSON.stringify({post_type:'message',message_type:'private',user_id:id,self_id:987654,message_id:id,sender:{nickname:'test'},raw_message:content,message:[{type:'text',data:{text:content}}]})})
 deliver(999999);await wait(100);assert.equal(prompts.length,0)
 deliver(123456);await until(()=>prompts.length===1,'no prompt')
 const session={id:prompts[0].sessionId}
 hooks['session/event'](session,{type:'assistant/message',data:{message:{content:[{type:'text',text:'好，我记住了。'}]}}})
 hooks['session/event'](session,{type:'turn/end',data:{reason:{kind:'completed'}}})
 await until(()=>sent.length,'no outbound')
 assert.equal(sent.length,1);assert.equal(String(sent[0].user_id),'123456')
 assert.equal(roles.get('qq-girlfriend').soulState.growthV2.enabled,true)
 assert.ok(sections['qq:persona'])
 assert.ok(defs.shen_inner_update)
 const update=()=>defs.shen_inner_update.execute({like:'文学',reflection_reason:'发现新视角'})
 await update();await update()
 assert.equal(roles.get('qq-girlfriend').soulState.growthV2.events.length,1)
 assert.equal(roles.get("qq-girlfriend").soulState.growthV2.events[0].reason,"发现新视角")
 assert.ok(sections['qq:persona'].text().includes('观察中'))
 assert.ok(tick)
 const clock=Date.now
 try{
  const start=clock()
  Date.now=()=>start+86400000
  await update()
  const history=path.join(root,'qq-bridge','browse-history.jsonl')
  fs.writeFileSync(history,JSON.stringify({chatKey:'private:123456',origin:'tool',action:'search',tool:'web_search',at:Date.now(),ok:true,results:[
    {title:'文学欣赏方法',url:'https://www.bilibili.com/video/av10001?from=mock'},
    {title:'文学分析的局限',url:'https://www.douyin.com/video/11111111'}]})+'\n')
  process.env.DSH_QQ_DISCOVERY='1'
  sockets[0].handlers.close()
  tick()
  assert.equal(roles.get('qq-girlfriend').soulState.goalsV1.history.length,1)
  tick()
  assert.equal(roles.get('qq-girlfriend').soulState.goalsV1.history.length,1)
  fs.appendFileSync(source,'\n反例 | other | 另一组的虚构反例')
  tick()
  assert.equal(roles.get('qq-girlfriend').soulState.goalsV1.history.at(-1).to,'证据冲突')
  assert.equal(fs.readdirSync(path.join(goals,'待核问题')).length,1)
  console.log('PASS offline discovery from two mock private sources, three ticks, one pending question')
  assert.equal(sent.length,1)
  assert.equal(prompts.length,1)
  console.log('PASS offline timer, adaptive topic match, evidence revision, no extra outgoing messages')
 }finally{Date.now=clock}
 await wait(5300);assert.equal(sockets.length,2)
 const views=path.join(root,'views')
 process.env.DSH_QQ_VIEWS_DIR=views
 const sample=await prepare(views)
 sample.book.accept(sample.name,sample.book.inspect(sample.name).token,'测试确认原因')
 deliver(999999,'查看当前观点 reading')
 await wait(80)
 assert.equal(sent.length,1)
 deliver(123456,'查看当前观点 reading')
 await until(()=>sent.length===2,'no view')
 assert.ok(JSON.stringify(sent[1]).includes('均有提高'))
 await prepare(views,2)
 deliver(123456,'查看当前观点 reading')
 await until(()=>sent.length===3,'no updated view')
 assert.ok(JSON.stringify(sent[2]).includes('待复核'))
 assert.equal(prompts.length,1)
 console.log('PASS synthetic owner query, outsider blocked, no model turn, stale flag')
 console.log('PASS mock OneBot owner inbound, outsider ignored, role persisted, simulated assistant outbound and reconnect')
 status=0
}finally{
 for(const f of tasks.reverse())f?.()
 db.close();fs.rmSync(root,{recursive:true,force:true})
 if(!status)process.exit(0)
}
