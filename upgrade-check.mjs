import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'qq-migration-'))
const file=path.join(root,'roles.sqlite'),snapshot=file+'.before'
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const owner='123456',preset='demo'
async function modules(dir){
 const load=name=>import(pathToFileURL(path.resolve(dir,name)).href)
 return {...await load('package/src/roles.js'),...await load('profile.mjs'),...await load('growth.mjs'),...await load('goals.mjs')}
}
const old=await modules(process.argv[2]),next=await modules(import.meta.dirname)
let db
function session(lib){
 db=new DatabaseSync(file)
 const store=lib.roleStorage(db)
 return {store,profile:lib.ownerProfile(store,owner,preset,'private:'+owner)}
}
try{
 fs.mkdirSync(path.join(root,'材料'))
 fs.writeFileSync(path.join(root,'材料','read.md'),'# 文学阅读？\n支持 | a | 甲组有提升\n反例 | b | 乙组无提升')
 let {store,profile}=session(old)
 profile.handle('开启用户认知');profile.handle('我喜欢文学')
 profile.handle('确认记忆 '+profile.handle('查看用户认知').match(/[0-9a-f]{8}/)[0])
 const s={},now=Date.now()
 old.growthEngine(s,owner).ownerInput('开启人格成长')
 for(const n of [2,1])old.growthEngine(s,owner,now-n*86400000).signal('文学',1)
 old.goalTick(root,s,owner)
 old.researchControl(root,s,owner,'暂停专题 read')
 store.put(preset,{persona:'测试角色',soulState:s})
 const other=store.put('other',{persona:'其他角色'})
 db.close()
 fs.copyFileSync(file,snapshot)
 const before=sha(snapshot)
 console.log('PASS QQ.18 synthetic profile, confirmed preference, sustained topic and paused research snapshot')
 ;({store,profile}=session(next))
 const state=store.get(preset).soulState
 assert.equal(next.growthEngine(state,owner).bias('文学'),4)
 assert.equal(next.writingList(root,state,owner).length,0)
 assert.match(next.researchControl(root,state,owner,'查看研究进度 read').text,/已暂停/)
 assert.match(profile.hint(),/文学/)
 profile.handle('我不喜欢文学')
 assert.equal(profile.hint(),'')
 assert.deepEqual(store.get('other'),other)
 assert.equal(next.ownerProfile(store,owner,'other','private:'+owner).hint(),'')
 next.researchControl(root,state,owner,'恢复专题 read')
 next.mindCommand(root,state,owner,'开启自主研究')
 assert.match(next.mindCommand(root,state,owner,'查看自我模型').text,/今日剩余尝试 2/)
 assert.equal(next.writingList(root,state,owner)[0].form,'分歧对照')
 store.update(preset,{soulState:state},store.get(preset).revision)
 db.close()
 assert.notEqual(sha(file),before)
 console.log('PASS new version loads old database; suspension, role separation and creative resume')
 fs.copyFileSync(snapshot,file)
 assert.equal(sha(file),before)
 ;({store,profile}=session(old))
 assert.deepEqual(store.get(preset).soulState,s)
 assert.deepEqual(store.get('other'),other)
 assert.match(profile.hint(),/文学/)
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
 console.log('PASS offline snapshot rollback, SHA256 and SQLite integrity, exact state and owner preference')
}finally{if(db?.isOpen)db.close();fs.rmSync(root,{recursive:true,force:true})}
