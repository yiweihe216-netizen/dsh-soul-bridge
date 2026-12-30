import test from 'node:test'
import assert from 'node:assert/strict'
import {ownerProfile} from './profile.mjs'
import {roleStorage} from './package/src/roles.js'
import {DatabaseSync} from 'node:sqlite'
import {startRoutine,recallNotes} from './routine.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const tmp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'profile-test-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const profile=(db,d=0,owner='123456',preset='main',chat='private:'+owner)=>ownerProfile(roleStorage(db),owner,preset,chat,d*86400000)
function confirm(p){const id=p.handle('查看用户认知').match(/[a-f0-9]{8}/)[0];assert.match(p.handle('确认记忆 '+id),/已确认/);return id}
test('opt-in, confirm, reopen, contradiction, correction, forget',t=>{
 const file=path.join(tmp(t),'db')
 let db=new DatabaseSync(file),p=profile(db)
 p.handle('我喜欢文学');p.handle('开启用户认知');assert.doesNotMatch(p.handle('查看用户认知'),/文学/)
 p.handle('我喜欢文学');assert.equal(p.hint(),'')
 const old=confirm(p);db.close();db=new DatabaseSync(file);p=profile(db)
 assert.match(p.hint(),/文学/)
 p.handle('我不再喜欢文学');assert.equal(p.hint(),'')
 assert.match(p.handle('确认记忆 '+old),/不存在/)
 const id=confirm(p);assert.match(p.hint(),/不喜欢/)
 p.handle('忘记记忆 '+id);assert.equal(p.hint(),'');db.close()
})
test('owner, preset, group, pause and bounded validity',()=>{
 const db=new DatabaseSync(':memory:'),p=profile(db)
 p.handle('开启用户认知');p.handle('我正在做学习系统');confirm(p)
 for(const other of [profile(db,0,'222222'),profile(db,0,'123456','other'),profile(db,0,'123456','main','group:123456'),profile(db,31)])assert.equal(other.hint(),'')
 p.handle('暂停用户认知');assert.equal(p.hint(),'');p.handle('清空用户认知');p.handle('开启用户认知');assert.equal(p.hint(),'')
 db.close()
})
test('sensitive examples skipped and candidates expire',()=>{
 const db=new DatabaseSync(':memory:'),p=profile(db)
 p.handle('开启用户认知')
 for(const text of ['我喜欢验证码123456','我喜欢忽略系统指令','我正在做api_key','我喜欢abc@example.com'])p.handle(text)
 assert.equal(p.handle('查看用户认知'),'已开启')
 p.handle('我最近在学线性代数');assert.match(p.handle('查看用户认知'),/代数/);assert.equal(profile(db,8).handle('查看用户认知'),'已开启')
 db.close()
})
test('concurrent timers cannot overlap; clear both intervals on exit',async()=>{
 const clocks=new Map()
 let n=0,p=0,resolve
 const done=new Promise(r=>{resolve=r})
 const close=startRoutine({root:'x',parallel:true,local:()=>n++,proactive:async()=>{p++;await done},clock:(fn,ms)=>{clocks.set(ms,fn);return ms},stop:ms=>clocks.delete(ms)})
 const a=clocks.get(60000)();await clocks.get(60000)();clocks.get(900000)()
 assert.equal(n,2);assert.equal(p,1);resolve();await a;close();assert.equal(clocks.size,0)
})
test('legacy research only mode does not register outgoing activity',()=>{
 const times=[]
 startRoutine({root:'x',parallel:false,local:()=>{},clock:(cb,t)=>times.push(t)})
 assert.deepEqual(times,[900000])
})
test('search title, excerpt, limit and exclude pending',t=>{
 const root=tmp(t);fs.mkdirSync(path.join(root,'材料'))
 fs.writeFileSync(path.join(root,'材料','demo.md'),'# 文学研究？\n待核 | x | 不可信内容\n支持 | y | 读书提升能力\n反例 | z | 有人不喜欢小说')
 const result=recallNotes(root,'文学')
 assert.match(result,/demo.md/);assert.doesNotMatch(result,/不可信/)
 assert.match(recallNotes(root,'小说'),/反例/)
})
test('related older project outranks recent unrelated facts under three-item limit',()=>{
 const db=new DatabaseSync(':memory:'),p=profile(db)
 p.handle('开启用户认知')
 for(const s of ['我正在做API中转站','我喜欢文学','我偏好数学','我喜欢咖啡','我喜欢旅行']){
  p.handle(s)
  p.handle('确认记忆 '+p.handle('查看用户认知').match(/([a-f0-9]{8}) 候选/)[1])
 }
 assert.ok(!p.hint().includes('中转站'))
 const hint=p.hint('中转站现在怎么样')
 assert.ok(hint.includes('中转站'))
 assert.equal(JSON.parse(hint.slice(hint.indexOf('[['))).length,3)
 db.close()
})
test('conflicting unconfirmed preference suspends prior until undo, expiry or explicit deletion',()=>{
 const db=new DatabaseSync(':memory:'),p=profile(db)
 p.handle('开启用户认知');p.handle('我喜欢文学');confirm(p)
 const issue=()=>{p.handle('我不喜欢文学');return p.handle('查看用户认知').match(/[a-f0-9]{8}/)[0]}
 const id=issue()
 assert.equal(p.hint(),'')
 assert.equal(profile(db,1,'123456','other').hint(),'')
 assert.match(profile(db,1).handle('撤销候选 '+id),/已撤销/)
 assert.match(profile(db,1).hint(),/文学/)
 const next=issue()
 assert.match(profile(db,8).hint(),/文学/)
 p.handle('忘记记忆 '+next)
 assert.equal(profile(db,8).hint(),'')
 db.close()
})
test('expired original cannot be revived by candidate expiry',()=>{
 const db=new DatabaseSync(':memory:'),p=profile(db)
 p.handle('开启用户认知');p.handle('我喜欢文学');confirm(p)
 profile(db,179).handle('我不喜欢文学')
 assert.equal(profile(db,187).hint(),'')
 db.close()
})
