import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {persona} from '../src/persona.js'
import {vault} from '../src/vault.js'
import {mind} from '../src/mind.js'
import {cycle} from '../worker/cycle.mjs'
import {repair} from '../worker/guard.mjs'
import {fixture} from './arena.js'
const cwd=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'bridge66-')))
const file=join(cwd,'demo.sqlite'),db=new DatabaseSync(file),s={header:{cwd}}
try{
  const p=persona(db),n=vault(db,p,null,'demo'),m=mind(db,p,n,'demo',file)
  const cmd=x=>m.command(s,x)
  n(s,'bind',cwd)
  const {id}=cmd('on')
  const dir=m.open(s).lib().root
  console.log('6.6 离线评估｜临时数据库与合成材料，不连接网络')
  const cases=fixture({cmd,m,s})
  const report=cmd('audit')
  for(const [name,r] of Object.entries(report.result)){
    console.log(name,'选型题首位命中',r.train.ok+'/'+r.train.n,'验证题首位命中',r.hold.ok+'/'+r.hold.n,'验证题前三命中',r.hold.top3.good+'/'+r.hold.top3.total)
  }
  const first=()=>cmd('find '+cases[0].q)[0].file
  const base=first()
  const promote=cmd('tune on')
  assert.equal(promote.active,'heading')
  console.log('题目',cases[0].q,'启用前',base,'启用后',first(),'期望',cases[0].file)
  assert.equal(first(),cases[0].file)
  fs.writeFileSync(join(dir,'a7.md'),'# 原始文件\n货币政策')
  fs.writeFileSync(join(dir,'z7.md'),'# 货币政策\n目录')
  const added=cmd('hold 货币政策 | a7.md')
  const r=added.report
  console.log('新增反向样本后，验证组基线',r.result.base.hold.ok+'/4，标题加权',r.result.heading.hold.ok+'/4，退步题数',r.result.heading.losses.length)
  assert.equal(r.active,'base')
  assert.equal(first(),base)
  console.log(r.decision,'，恢复为',first())
  cmd('learn on')
  m.observe(s,'我喜欢简明回复')
  cmd('accept '+cmd('status').facts[0].id)
  const session2={id:'other',header:{cwd}}
  assert(m.prompt(session2).includes('简明回复'))
  m.observe(session2,'我不喜欢简明回复')
  assert(!m.prompt(s).includes('简明回复'))
  console.log('用户认知｜确认项跨会话可用，矛盾陈述触发暂停。真实偏好预测准确率未测。')
  cmd('seed 经济学')
  cmd('sources local')
  p.write(s,'core','表达简洁，记得区分事实与推测')
  cmd('note 经济学案例甲')
  cmd('note 经济学案例乙')
  const mock=async()=>({pick:0,draft:'研究两个不同的案例。'})
  for(let i=0;i<2;i++){cmd('now');await cycle(file,id,{model:mock})}
  const rows=cmd('journal')
  assert.equal(rows.at(-1).verdict,'重复草稿')
  assert.equal(p.status(s).core,p.status(session2).core)
  console.log('人格｜跨会话核心配置保持一致。行为稳定性未测。')
  console.log('创作｜模拟模型重复提交相同草稿，保留',rows.filter(x=>x.output).length,'份。原创性未测。')
  console.log('资源｜模拟请求',cmd('metrics').rounds.requests,'次，保留选材',cmd('metrics').rounds.retained,'次。实际金额未测。')
  const side=join(cwd,'isolated')
  fs.mkdirSync(side)
  repair(side)
  fs.writeFileSync(join(side,'cycle.mjs'),'broken')
  fs.unlinkSync(join(side,'browser.mjs'))
  assert.equal(repair(side).length,2)
  assert.equal(repair(side).length,0)
  console.log('恢复｜一个文件损坏、一个文件丢失，均已恢复并通过再次检查。未知逻辑错误修复能力未测。')
  console.log('新知识迁移未测。合成题专为排序边界设计，不能代表个人知识库表现。')
}finally{db.close();fs.rmSync(cwd,{recursive:true,force:true})}
