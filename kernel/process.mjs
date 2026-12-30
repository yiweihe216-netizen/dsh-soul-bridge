import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {archive} from '../package/src/bridge.js'
import {spawn} from 'node:child_process'
import assert from 'node:assert/strict'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
const header={cwd:'/synthetic',agentPreset:'qq-bench',chatKey:'group:41'}
const connect=file=>{
 const db=new DatabaseSync(file)
 db.exec('PRAGMA busy_timeout=10000')
 return db
}
function source(db,sid,body,h=header){
 const row={...h,id:sid,createdAt:1}
 return archive(db,{listSessions:async()=>[{header:row}],readSession:async()=>({session:row,events:[{seq:1,type:'user/message',data:{role:'user',source:{kind:'user'},content:[{type:'text',text:body}]}}]})},{header:h,id:'live'})
}
const [file,mode,id]=process.argv.slice(2)
if(file){
 const started=performance.now(),db=connect(file)
 if(mode==='cold'){
  const api=source(db,'0','changed violet journal 档案 XM-99001')
  const search=async s=>{const x=await api('find',s);assert.ok(!x.truncated);return x.hits.map(r=>r.sid)}
  assert.deepEqual(await search('Where is docket0 beacon0?'),id==='1'?['0']:[])
  const ms=performance.now()-started
  assert.deepEqual(await search('XM-99001 在哪里？'),id==='2'?['0']:[])
  if(id==='1'){
   const {replaced,batch,total}=await api('apply',(await api('preview')).token)
   assert.equal(replaced,1);assert.equal(total,50000)
   fs.writeFileSync(file+'.batch',batch)
  }
  if(id==='2')assert.equal((await api('undo',fs.readFileSync(file+'.batch','utf8'))).removed,1)
  const report=await api('audit')
  assert.deepEqual(report,{checked:id==='1'?50000:49999,errors:0,ready:true})
  for(const patch of [{chatKey:'private:41'},{cwd:'/else'},{agentPreset:'qq-alt'}]){
   assert.equal((await archive(db,null,{header:{...header,...patch}})('find','Where is docket1 beacon1?')).hits.length,0)
  }
  db.close()
  console.log(JSON.stringify({id,openFirstQueryMs:ms,report}))
 }else{
  const api=source(db,mode==='race'?'shared':id,'synthetic journal marker'+id)
  if(mode==='crash'){
   await api('reindex','',{throwIfAborted(){process.exit(47)}})
   process.exit(1)
  }
  const {token}=await api('preview')
  fs.writeFileSync(file+id,'ready')
  const deadline=Date.now()+30000
  while(!fs.existsSync(file+mode)){
   if(Date.now()>deadline)throw Error('barrier')
   await new Promise(r=>setTimeout(r,10))
  }
  try{await api('apply',token)}
  catch(e){if(mode==='race'&&/变化/.test(e.message))process.exit(12);throw e}
  db.close()
 }
}else{
 const dir=fs.mkdtempSync(os.tmpdir()+'/qq41-'),dbfile=dir+'/history'
 try{
  const child=(args,out='inherit')=>new Promise((resolve,reject)=>{
   const p=spawn(process.execPath,args,{stdio:['ignore',out,'inherit']})
   p.on('error',reject);p.on('exit',resolve)
  })
  const run=(m,i)=>child([fileURLToPath(import.meta.url),dbfile,m,i])
  const group=async(m,ids)=>{
   const jobs=ids.map(i=>run(m,i))
   const end=Date.now()+30000
   while(!ids.every(i=>fs.existsSync(dbfile+i))){
    if(Date.now()>end)throw Error('child timeout')
    await new Promise(r=>setTimeout(r,15))
   }
   fs.writeFileSync(dbfile+m,'go')
   return (await Promise.all(jobs)).sort((a,b)=>a-b)
  }
  let db=connect(dbfile)
  db.exec('PRAGMA journal_mode=WAL')
  archive(db,null,{header})
  db.close()
  assert.deepEqual(await group('write',['1','2','3','4']),[0,0,0,0])
  assert.deepEqual(await group('race',['5','6']),[0,12])
  assert.equal(await run('crash','7'),47)
  db=connect(dbfile)
  const api=archive(db,null,{header})
  assert.deepEqual(await api('audit'),{checked:5,errors:0,ready:true})
  assert.equal((await api('find','Which synthetic journal?')).hits.length,5)
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  db.close()
  console.log('PASS 4 simultaneous writes, conflicting previews 1 commit 1 stale, abrupt process exit during rebuild, cold restart 5 intact, audit and integrity_check')
  assert.equal(await child(['kernel/bench.mjs','.','50000',dir+'/large'],'ignore'),0)
  for(const stage of ['1','2','3'])assert.equal(await child([fileURLToPath(import.meta.url),dir+'/large','cold',stage]),0)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
