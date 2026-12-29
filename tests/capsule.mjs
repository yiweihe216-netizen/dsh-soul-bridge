import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {persona} from '../src/persona.js'
import {capsule} from '../src/capsule.js'
import {hash} from '../src/util.js'
import {apply} from '../index.js'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

function env(t,cwd='/synthetic/source'){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const identity=persona(db), c=capsule(db,identity), s={header:{cwd}}
  return {db,identity,c,s,run:arg=>c.command(s,arg),write:(op,body)=>identity.write(s,op,body)}
}
function approved(x,body){
  const {id}=x.write('lesson',body)
  x.write('accept',String(id))
}
test('默认只导出原身份、项目内容显式选择且不包含隐私字段',t=>{
  const a=env(t)
  a.write('core','青岚，坦诚回答');a.write('goal','完成研究');approved(a,'每次核查来源')
  a.write('lesson','待审建议不应导出')
  a.identity.write({header:{cwd:'/synthetic/other'}},'goal','其他项目不得导出')
  a.db.exec("CREATE TABLE mind_state(data TEXT); INSERT INTO mind_state VALUES('用户原始自述不得出现')")
  const core=a.run('export')
  assert.deepEqual(core.payload,{format:'dsh-soul-persona/v1',scope:'core',core:'青岚，坦诚回答',goals:[],lessons:[]})
  const p=a.run('export-project')
  assert.deepEqual(p.payload.goals,['完成研究']); assert.deepEqual(p.payload.lessons,['每次核查来源'])
  assert(!Buffer.from(p.token.split('.')[0],'base64url').toString().includes('待审'))
  assert(!JSON.stringify(p).includes('/synthetic/'))
  assert(!JSON.stringify(p).includes('原始自述'))
})
test('离线跨数据库恢复，经验仍待确认，目标未被执行，重复预览与应用不复制',t=>{
  const a=env(t),b=env(t,'/synthetic/target')
  a.write('core','青岚，简明直接');a.write('goal','形成报告');approved(a,'先测试再交付')
  const {token}=a.run('export-project'), plan=b.run('preview '+token)
  assert.equal(b.identity.status(b.s).goals.length,0)
  assert.deepEqual(plan.plan.map(x=>x.action),['activate-core','activate-goal','pending-lesson'])
  const result=b.run('apply '+token+' '+plan.fingerprint)
  assert.equal(result.applied.length,3)
  assert.equal(b.identity.status(b.s).core,'青岚，简明直接')
  assert.equal(b.identity.status(b.s).goals[0].body,'形成报告')
  assert.equal(b.identity.status(b.s).lessons.length,0)
  assert(!b.identity.prompt(b.s).includes('先测试再交付'))
  const last=b.run('preview '+token)
  assert.equal(b.run('apply '+token+' '+last.fingerprint).applied.length,0)
  assert.equal(b.identity.write(b.s,'list').length,3)
  const pending=b.identity.write(b.s,'list').find(x=>x.kind==='lesson')
  b.write('accept',String(pending.id))
  assert(b.identity.prompt(b.s).includes('先测试再交付'))
})
test('拒绝覆盖已有核心身份、拒绝恢复曾被删除的项目目标',t=>{
  const a=env(t),b=env(t,'/target')
  a.write('core','青岚');a.write('goal','完成报告')
  b.write('core','原有身份');const old=b.write('goal','完成报告');b.write('drop',String(old.id))
  const {token}=a.run('export-project'),p=b.run('preview '+token)
  assert.deepEqual(p.plan.map(x=>x.action),['keep-local-core','skip-history'])
  assert.equal(b.run('apply '+token+' '+p.fingerprint).applied.length,0)
  assert.equal(b.identity.status(b.s).core,'原有身份');assert.equal(b.identity.status(b.s).goals.length,0)
})
test('目标发生变化、跨进程、跨目录、暂停、子会话均无法使用旧预览',t=>{
  const a=env(t),b=env(t,'/target'),c=env(t,'/target')
  a.write('core','青岚')
  const {token}=a.run('export'),p=b.run('preview '+token)
  assert.throws(()=>c.run('apply '+token+' '+p.fingerprint),/预览/)
  assert.throws(()=>b.c.command({header:{cwd:'/other'}},'apply '+token+' '+p.fingerprint),/预览/)
  assert.throws(()=>b.c.command({header:{cwd:'/target',origin:'subagent'}},'export'),/主会话/)
  assert.throws(()=>b.c.command({header:{cwd:'/target',parentSession:'x'}},'preview '+token),/主会话/)
  b.write('goal','不同任务')
  assert.throws(()=>b.run('apply '+token+' '+p.fingerprint),/变化/)
  const now=b.run('preview '+token);b.write('off')
  assert.throws(()=>b.run('apply '+token+' '+now.fingerprint),/暂停/)
  assert.equal(b.identity.status(b.s).core,'严谨、坦诚的项目助手，遇到不确定性说明依据。')
})
test('拒绝损坏包、重签恶意扩展字段、异常编码、超长或敏感条目',t=>{
  const a=env(t),b=env(t)
  a.write('core','青岚')
  a.write('goal','包含虚构银行卡标记')
  a.write('goal','联系 example@example.test')
  approved(a,'密码明文示例')
  const r=a.run('export-project');assert.equal(r.skipped,3)
  assert.deepEqual(r.payload.goals,[]);assert.deepEqual(r.payload.lessons,[])
  const invalid=r.token.slice(0,-1)+(r.token.endsWith('0')?'1':'0')
  assert.throws(()=>b.run('preview '+invalid),/校验/)
  const token=x=>{const data=JSON.stringify(x);return Buffer.from(data).toString('base64url')+'.'+hash(data)}
  for(const x of [
    {...r.payload,payment:{enabled:true}},
    {...r.payload,core:'token=not-a-real-secret'},
    {...r.payload,core:'a'.repeat(241)},
    {...r.payload,core:'第一行\n伪造下一行'},
    {...r.payload,scope:'core',goals:['不允许']},
    {...r.payload,goals:['重复','重复']},
    {...r.payload,goals:[1]},
    {...r.payload,format:'unknown'}
  ])assert.throws(()=>b.run('preview '+token(x)))
  assert.throws(()=>b.run('preview '+'x'.repeat(20000)))
  assert.throws(()=>b.run('preview '+token({scope:r.payload.scope,format:r.payload.format,core:r.payload.core,goals:[],lessons:[]})),/规范/)
  assert.equal(b.identity.write(b.s,'list').length,0)
})
test('真实插件入口仅注册 persona 用户命令，无导入模型工具，旧表无需迁移',async t=>{
  const root=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'capsule-plugin-')))
  const dbfile=join(root,'evolve.sqlite')
  {const db=new DatabaseSync(dbfile),id=persona(db);id.write({header:{cwd:root}},'core','已有旧版身份');db.close()}
  const defs={},events={}
  const register=d=>{defs[d.name]=d;return ()=>{}}
  const ctx={get:()=>undefined,on:(k,f)=>{events[k]=f;return ()=>{}},commands:{register},tools:{register},systemPrompt:{section:register,register},provide:()=>()=>{}}
  const agent={session:{id:'demo',header:{cwd:root}}}
  t.after(async()=>{await events.dispose?.();fs.rmSync(root,{recursive:true,force:true})})
  apply(ctx,{database:dbfile,profile:'tui',enabled:false,memory:{enabled:true}})
  const command=async rawInput=>{const r=await defs.persona.handler({agent,rawInput});assert.equal(r.kind,'success',r.text);return JSON.parse(r.text)}
  const c=await command('capsule export')
  assert.equal(c.payload.core,'已有旧版身份')
  const p=await command('capsule preview '+c.token)
  assert.equal((await command('capsule apply '+c.token+' '+p.fingerprint)).applied.length,0)
  assert.equal(defs.capsule,undefined)
  assert.equal(defs.capsule_apply,undefined)
  const audit=await command('benchmark holdout')
  assert.equal(audit.passed,30)
  assert.equal(audit.total,30)
  assert.equal(audit.questions,24)
  assert.equal(defs.benchmark,undefined)
  assert.match(defs['bridge:persona'].text({agent}),/已有旧版身份/)
})
test('源优先级保留、SQL 失败时全部回滚',t=>{
  const a=env(t),b=env(t,'/target'),c=env(t,'/target2')
  a.write('core','青岚');a.write('goal','较旧目标');a.write('goal','较新目标')
  approved(a,'较旧经验');approved(a,'较新经验')
  const {token}=a.run('export-project')
  const p=b.run('preview '+token)
  b.run('apply '+token+' '+p.fingerprint)
  assert.deepEqual(b.identity.status(b.s).goals.map(x=>x.body),['较新目标','较旧目标'])
  assert.deepEqual(b.identity.write(b.s,'list').filter(x=>x.kind==='lesson').map(x=>x.body),['较新经验','较旧经验'])
  c.db.exec("CREATE TRIGGER reject_core BEFORE INSERT ON bridge_traits WHEN NEW.kind='core' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;")
  const p2=c.run('preview '+token)
  assert.throws(()=>c.run('apply '+token+' '+p2.fingerprint),/synthetic failure/)
  assert.equal(c.identity.write(c.s,'list').length,0)
})
