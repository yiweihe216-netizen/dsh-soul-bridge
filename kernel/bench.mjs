import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [root,size,file]=process.argv.slice(2),n=Number(size)
const {archive}=await import(pathToFileURL(root+'/package/src/bridge.js'))
const header={cwd:'/synthetic',agentPreset:'qq-bench',chatKey:'group:41'}
const name=i=>String.fromCharCode(0x4e00+Math.floor(i/200),0x5400+i%200)
const body=i=>'档案 公共 蓝图 '+name(i)+' docket'+i+' beacon'+i+' XM-'+i+' 计划 archive common'
const start=performance.now()
let db=new DatabaseSync(file)
for(let j=0;j<n;j+=1000){
 const list=Array.from({length:Math.min(1000,n-j)},(_,k)=>({header:{...header,id:String(j+k),createdAt:j+k+1}}))
 const query={listSessions:async()=>list,readSession:async id=>({session:list[Number(id)-j].header,events:[{type:'user/message',seq:1,data:{role:'user',source:{kind:'user'},content:[{type:'text',text:body(Number(id))}]}}]})}
 const api=archive(db,query,{header,id:'live'})
 assert.equal((await api('apply',(await api('preview')).token)).added,list.length)
}
const writeMs=performance.now()-start
db.close()
const t=performance.now()
db=new DatabaseSync(file)
const api=archive(db,null,{header})
assert.equal((await api('status')).total,n)
const openMs=performance.now()-t
let seed=4109
const tasks=[]
for(const i of [0,n-1,...Array.from({length:10},()=> (seed=seed*16807%2147483647)%n)]){
 for(const [lang,q] of [['zh',name(i)+'在哪里？'],['en','Where is docket'+i+' beacon'+i+'?'],['mix','XM-'+i+' 在哪里？']])tasks.push({lang,q,i})
}
tasks.push({lang:'dense',q:'Where is the common archive?',i:-1})
const results=[]
for(const {lang,q,i} of tasks){
 const begin=performance.now(),r=await api('find',q),ms=performance.now()-begin
 const ranks=r.hits.slice(0,5).map(x=>Number(x.sid))
 if(r.truncated)assert.equal(ranks.length,0)
 assert.equal(r.evidence.allowPersonaWrite,false)
 results.push({lang,i,ranks,ms,cut:!!r.truncated,reason:r.reason})
}
db.close()
console.log(JSON.stringify({n,writeMs,openMs,bytes:fs.statSync(file).size,rssKiB:process.resourceUsage().maxRSS,results}))
