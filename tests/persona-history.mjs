import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {persona} from '../src/persona.js'
import {growth} from '../src/growth.js'
import {capsule} from '../src/capsule.js'
import {apply} from '../index.js'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

const session=cwd=>({header:{cwd}})
const s=session('/synthetic/a'), other=session('/synthetic/b')
function env(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());return {db,p:persona(db)}}
test('长期身份明确替换、停用不会偷偷恢复旧版本、人工可复原',t=>{
  const {p}=env(t)
  const a=p.write(s,'core','初始风格'), b=p.write(s,'core','第二版风格')
  assert.equal(p.status(other).core,'第二版风格')
  assert.equal(p.write(s,'list').find(r=>r.id===a.id).state,'superseded')
  p.write(s,'drop',String(b.id))
  assert(!p.prompt(s).includes('初始风格'))
  assert(!p.prompt(s).includes('第二版风格'))
  p.write(s,'restore',String(a.id))
  assert.equal(p.status(other).core,'初始风格')
  assert.deepEqual(p.write(s,'history').map(r=>r.action),['restore','drop','create','supersede','create'])
  assert(p.write(s,'history').every(r=>r.scope==='profile'&&r.source==='user'))
})
test('待审拒绝不再被相同自动建议复活，实际拒绝状态正确，人工可重新提案',t=>{
  const {p}=env(t)
  const a=p.write(s,'lesson','待核查流程','model-proposal')
  assert.equal(p.write(s,'drop',String(a.id)).state,'rejected')
  assert.throws(()=>p.write(s,'restore',String(a.id)))
  assert.deepEqual(p.write(s,'lesson','待核查流程','model-proposal'),{id:a.id,state:'rejected',duplicate:true})
  assert.deepEqual(p.write(s,'lesson','待核查流程','automatic-review'),{id:a.id,state:'rejected',duplicate:true})
  assert.equal(p.write(s,'history').length,2)
  const b=p.write(s,'lesson','待核查流程')
  assert.notEqual(b.id,a.id)
  p.write(s,'accept',String(b.id))
  assert(p.prompt(s).includes('待核查流程'))
})
test('冲突可暂停目标或已审批经验，未审经验无法借恢复提前生效',t=>{
  const {p}=env(t)
  const a=p.write(s,'goal','复现实验'),b=p.write(s,'lesson','方案甲'),c=p.write(s,'lesson','方案乙')
  p.write(s,'accept',String(b.id));p.write(s,'hold',String(b.id));p.write(s,'hold',String(a.id))
  assert(!p.prompt(s).includes('方案甲'));assert(!p.prompt(s).includes('复现实验'))
  assert.throws(()=>p.write(s,'hold',String(c.id)))
  assert.throws(()=>p.write(s,'restore',String(c.id)))
  p.write(s,'accept',String(c.id));assert(p.prompt(s).includes('方案乙'))
  p.write(s,'hold',String(c.id));p.write(s,'restore',String(b.id));p.write(s,'restore',String(a.id))
  assert(p.prompt(s).includes('方案甲'));assert(!p.prompt(s).includes('方案乙'));assert(p.prompt(s).includes('复现实验'))
  assert.throws(()=>p.write(other,'restore',String(c.id)))
  assert.equal(p.write(other,'history',String(a.id)).length,0)
})
test('非人工来源不能变更已确认身份、目标或候选状态，事件无原文、路径、时序可查',t=>{
  const {p}=env(t)
  const a=p.write(s,'lesson','虚构私人事项','model-proposal')
  for(const source of ['model-proposal','automatic-review','capsule-import','mind-adopt'])
    for(const op of ['accept','drop','restore','hold','off'])assert.throws(()=>p.write(s,op,String(a.id),source))
  assert.throws(()=>p.write(s,'core','改变人格','model-proposal'))
  assert.throws(()=>p.write({...s,header:{...s.header,origin:'subagent'}},'accept',String(a.id)))
  p.write(s,'accept',String(a.id))
  const hist=p.write(s,'history',String(a.id))
  assert.deepEqual(hist.map(x=>[x.source,x.prior,x.next]),[['user','pending','active'],['model-proposal',null,'pending']])
  assert(hist[0].event>hist[1].event)
  assert(!JSON.stringify(hist).includes('虚构私人事项'));assert(!JSON.stringify(hist).includes('/synthetic/'))
  assert.deepEqual(p.write(other,'history'),[])
})
test('老版本已有条目保留，不伪造来源；首个变更才留下真实记录',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close())
  db.exec("CREATE TABLE bridge_traits(id INTEGER PRIMARY KEY AUTOINCREMENT,space TEXT,kind TEXT,body TEXT,state TEXT,created INTEGER); INSERT INTO bridge_traits(space,kind,body,state,created) VALUES('profile','core','旧身份甲','active',1),('profile','core','旧身份乙','active',2),('dir:/synthetic/a','lesson','旧经验','active',3)")
  const p=persona(db)
  assert.equal(p.status(s).core,'旧身份乙')
  assert.equal(p.write(s,'history').length,0)
  p.write(s,'drop','2')
  assert(!p.prompt(s).includes('旧身份甲'));assert(p.prompt(s).includes('旧经验'))
  assert.deepEqual(p.write(s,'history').map(r=>[r.trait,r.action]),[[2,'drop'],[1,'supersede']])
  assert.equal(p.write(s,'history','3').length,0)
  p.write(s,'restore','1');assert.equal(p.status(s).core,'旧身份甲')
})
test('事件写入失败原子回滚，外层事务同样可撤销状态与审计',t=>{
  const {db,p}=env(t)
  p.write(s,'core','原身份')
  db.exec("CREATE TRIGGER fail_event BEFORE INSERT ON bridge_trait_events WHEN NEW.action='create' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END")
  assert.throws(()=>p.write(s,'core','新身份'),/synthetic failure/)
  assert.equal(p.status(s).core,'原身份');assert.equal(p.write(s,'history').length,1)
  db.exec('DROP TRIGGER fail_event; BEGIN IMMEDIATE')
  p.write(s,'goal','外层事务目标')
  db.exec('ROLLBACK')
  assert.equal(p.status(s).goals.length,0);assert.equal(p.write(s,'history').length,1)
})
test('自动复盘、导入与人工确认来源可区分；跨库审计不随迁移包导出',t=>{
  const {db,p}=env(t),g=growth(db,p)
  for(let i=0;i<2;i++)p.observe(s,{toolCalls:1,toolErrors:1,corrections:0,complete:true})
  g.command(s,'review')
  const [r]=p.write(s,'history');assert.equal(r.source,'automatic-review')
  p.write(s,'accept',String(r.trait))
  const a=capsule(db,p), {token}=a.command(s,'export-project')
  assert(!Buffer.from(token.split('.')[0],'base64url').toString().includes('automatic-review'))
  const b=env(t),c=capsule(b.db,b.p),pr=c.command(other,'preview '+token)
  c.command(other,'apply '+token+' '+pr.fingerprint)
  assert.equal(b.p.status(other).lessons.length,0)
  assert.deepEqual(b.p.write(other,'history').map(x=>x.source),['capsule-import'])
})
test('实际插件命令与工具入口：审计、批准、暂停、子会话防护',async t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'persona-history-')),defs={},events={}
  const register=d=>{defs[d.name]=d;return ()=>{}}
  const ctx={get:()=>undefined,on:(k,f)=>{events[k]=f;return ()=>{}},commands:{register},tools:{register},systemPrompt:{section:register,register},provide:()=>()=>{}}
  const agent={session:{id:'demo',header:{cwd:dir}}}
  t.after(async()=>{await events.dispose?.();fs.rmSync(dir,{recursive:true,force:true})})
  apply(ctx,{database:join(dir,'evolve.sqlite'),profile:'tui',enabled:false,memory:{enabled:true}})
  const cmd=async rawInput=>{const r=await defs.persona.handler({agent,rawInput});assert.equal(r.kind,'success',r.text);return JSON.parse(r.text)}
  const proposal=JSON.parse((await defs.bridge_reflect.execute({proposal:'先核验实际输入'},{agent})).text)
  assert(!defs['bridge:persona'].text({agent}).includes('先核验实际输入'))
  await cmd('accept '+proposal.id);assert(defs['bridge:persona'].text({agent}).includes('先核验实际输入'))
  await cmd('hold '+proposal.id);assert(!defs['bridge:persona'].text({agent}).includes('先核验实际输入'))
  const hist=await cmd('history '+proposal.id)
  assert.deepEqual(hist.map(r=>r.source),['user','user','model-proposal'])
  const child={session:{id:'child',header:{cwd:dir,parentSession:'demo'}}}
  assert.equal((await defs.persona.handler({agent:child,rawInput:'restore '+proposal.id})).kind,'error')
  await assert.rejects(()=>defs.bridge_reflect.execute({proposal:'子会话建议'},{agent:child}))
  assert.equal(defs.persona_history,undefined)
})
test('导入预览即使在状态往返后也不可复用；其他项目事件不使其失效',t=>{
  const a=env(t),b=env(t),src=capsule(a.db,a.p),dst=capsule(b.db,b.p)
  a.p.write(s,'core','源身份');const {token}=src.command(s,'export')
  const g=b.p.write(other,'goal','旧目标')
  const preview=dst.command(other,'preview '+token)
  b.p.write(other,'hold',String(g.id));b.p.write(other,'restore',String(g.id))
  assert.throws(()=>dst.command(other,'apply '+token+' '+preview.fingerprint),/变化/)
  const fresh=dst.command(other,'preview '+token)
  b.p.write(s,'goal','另一项目')
  assert.equal(dst.command(other,'apply '+token+' '+fresh.fingerprint).applied.length,1)
})
