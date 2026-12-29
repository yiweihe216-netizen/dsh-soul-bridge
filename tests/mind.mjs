import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {persona} from '../src/persona.js'
import {vault} from '../src/vault.js'
import {mind} from '../src/mind.js'
import {cycle} from '../worker/cycle.mjs'
import {repair} from '../worker/guard.mjs'
import {extract} from '../worker/browser.mjs'
function setup(t){
  const root=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'soul-')))
  const file=join(root,'test.sqlite'),db=new DatabaseSync(file)
  t.after(()=>{db.close();fs.rmSync(root,{recursive:true,force:true})})
  const p=persona(db),n=vault(db,p,null,'tui'),s={header:{cwd:root}}
  const m=mind(db,p,n,'tui',file),cmd=x=>m.command(s,x)
  n(s,'bind',root);cmd('on');cmd('seed 经济学,文学');cmd('sources local')
  const id=cmd('status').id
  return {root,db,s,p,m,cmd,n,id,file,run:opts=>cycle(file,id,opts)}
}
test('候选需确认，暂停与遗忘生效，过滤敏感内容',t=>{
  const {cmd,m,s}=setup(t)
  m.observe(s,'我喜欢晨跑');cmd('learn on')
  m.observe(s,'我喜欢短句');m.observe(s,'我喜欢密码123')
  assert.equal(cmd('status').facts.length,1)
  assert(!m.prompt(s).includes('短句'))
  const id=cmd('status').facts[0].id
  cmd('accept '+id);assert(m.prompt(s).includes('短句'))
  cmd('learn off');assert(!m.prompt(s).includes('短句'))
  cmd('forget '+id);assert.equal(cmd('status').facts.length,0)
  cmd('off');assert.equal(m.prompt(s),'')
})
test('按需检索、手改、删除、损坏自动重建',t=>{
  const {cmd,m,s,db}=setup(t)
  const f=cmd('note 经济学实践'+'案例'.repeat(1000))
  assert(!m.prompt(s).includes('实践'))
  assert(cmd('find 经济学')[0].snippet.length<=180)
  db.exec("UPDATE mind_files SET terms='bad'")
  assert.equal(cmd('find 经济学').length,1)
  const path=join(m.open(s).lib().root,f)
  fs.writeFileSync(path,'社会心理学研究')
  assert.equal(cmd('find 社会心理学')[0].file,f)
  fs.unlinkSync(path);assert.equal(cmd('find 心理学').length,0)
})
test('预算、重启、兴趣回退、草稿落盘',async t=>{
  const {cmd,run,m,s}=setup(t)
  cmd('note 经济学里的机会成本');cmd('schedule 15 1')
  assert.match(await run({model:async()=>null}),/^见闻/)
  assert.equal(cmd('history').length,1)
  assert(fs.existsSync(join(m.open(s).lib().root,cmd('status').draft)))
  cmd('now');assert.match(await run(),/预算/)
  cmd('undo');assert.equal(cmd('status').topics[0].weight,3)
})
test('模拟模型决定新兴趣、表达方式和创作，隔离用户资料',async t=>{
  const {cmd,m,s,run}=setup(t)
  cmd('learn on');m.observe(s,'我喜欢独自旅行')
  cmd('note 经济学原理')
  let data
  await run({model:async d=>{data=d;return {pick:0,reason:'试着研究选择偏好',topic:'行为经济学',voice:2,draft:'一段原创测试短文'}}})
  assert(!JSON.stringify(data).includes('旅行'))
  assert(m.prompt(s).includes('好奇追问'))
  assert(cmd('status').topics.some(x=>x.name==='行为经济学'))
  assert.equal(cmd('find 原创测试')[0].file,cmd('status').draft)
})
test('撤销授权后丢弃在途结果',async t=>{
  const {cmd,run}=setup(t)
  cmd('note 经济学原理')
  await assert.rejects(run({model:async()=>{cmd('off');return null}}))
  assert.equal(cmd('status').history,0)
})
test('项目隔离、子会话拒绝、解绑后停止',async t=>{
  const {m,s,run,n,root,cmd}=setup(t)
  assert.throws(()=>m.command({header:{...s.header,origin:'subagent'}},'on'))
  const other={header:{cwd:join(root,'other')}}
  n(other,'bind',root);m.command(other,'on')
  cmd('note 经济学原理')
  assert.deepEqual(m.command(other,'find 经济学'),[])
  n(s,'unbind');assert.match(await run(),/未启用/)
})
test('只允许受控主题和参数',t=>{
  const {cmd}=setup(t)
  for(const x of ['sources unknown','seed https://example.com','schedule 2 100','note password=example'])assert.throws(()=>cmd(x))
})
test('三站链接筛选、解析降级与阈值',async()=>{
  for(const prefix of ['www.bilibili.com/video/BV','www.douyin.com/video/','tieba.baidu.com/p/']){
    const key=prefix.includes('bili')?'bili':prefix.includes('douyin')?'douyin':'tieba'
    const rows=[['https://'+prefix+'123','真实格式示例甲'],['https://'+prefix+'124','真实格式示例乙'],['https://invalid.example/p/1','不应保留此链接']]
    const a=await extract({evaluate:async()=>[[],rows]},key)
    assert.equal(a.rule,1);assert.equal(a.items.length,2)
    assert.equal((await extract({evaluate:async()=>[[],rows.slice(0,1)]},key)).rule,0)
  }
})
test('监督器恢复缺失和损坏文件并备份，其他文件不改动',t=>{
  const {root}=setup(t)
  fs.writeFileSync(join(root,'browser.mjs'),'broken')
  fs.writeFileSync(join(root,'guard.mjs'),'untouched')
  assert.equal(repair(root).length,3);assert.deepEqual(repair(root),[])
  assert.equal(fs.readFileSync(join(root,'guard.mjs'),'utf8'),'untouched')
  assert(fs.readdirSync(root).some(f=>f.endsWith('.bak')))
})
test('跳过与错误均不擅自写入人格',async t=>{
  const {cmd,run}=setup(t)
  cmd('note 经济学原理')
  assert.equal(await run({model:async()=>({pick:-1})}),'主动跳过')
  cmd('seed 经济学');cmd('now')
  await run({model:async()=>({pick:900})})
  assert.equal(cmd('history').length,0)
})
test('本地新兴趣未经批准不进入网络查询，解析规则变更留痕',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 经济学')
  cmd('note 经济学研究')
  await run({model:async()=>({pick:0,reason:'新线索',topic:'私人主题',voice:1})})
  cmd('sources bili');cmd('now')
  let sent
  await run({visit:async(k,q)=>{sent=q;return {items:[{url:'https://www.bilibili.com/video/BV123',title:'测试经济学资料'}],rule:1}},model:async()=>null})
  assert.equal(sent,'经济学')
  assert.equal(cmd('status').rules.bili,1)
  assert(cmd('find 解析规则').length)
})
test('读完前三条后继续发现其余笔记',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 经济学');cmd('schedule 15 12')
  for(let i=0;i<8;i++)cmd('note 经济学测试文档'+i)
  for(let i=0;i<8;i++)await run({now:Date.UTC(2026,0,1,i),model:async()=>null})
  assert.equal(cmd('status').seen,8)
  assert.equal(cmd('find 经济学').length,3)
})
test('长视频编号保留，正文数字与陌生链接仍被筛查',async t=>{
  const {cmd,run}=setup(t)
  cmd('sources douyin')
  const url='https://www.douyin.com/video/7234567890123456789'
  await run({visit:async()=>({rule:0,items:[{title:'经济学里的选择',url}]}),model:async()=>null})
  assert.match(cmd('status').last,/见闻/)
  assert(cmd('find 经济学').some(x=>x.snippet.includes(url)))
  assert.throws(()=>cmd('note 我的号码是13800000000'))
  assert.throws(()=>cmd('note https://example.org/video/7234567890123456789'))
})
test('反馈只生效一次，撤回人格不撤销联网禁令',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 经济学');cmd('note 经济学研究')
  await run({model:async()=>null})
  assert.equal(cmd('rate -').topics[0].weight,2)
  assert.throws(()=>cmd('rate +'))
  cmd('revoke 经济学')
  assert.equal(cmd('undo').topics[0].weight,4)
  assert.equal(cmd('undo').topics[0].approved,false)
  cmd('sources bili');cmd('now')
  assert.match(await run(),/暂无批准/)
})
test('相反偏好暂停旧画像，等待重新确认',t=>{
  const {cmd,m,s}=setup(t)
  cmd('learn on')
  m.observe(s,'我喜欢长篇解释')
  cmd('accept '+cmd('status').facts[0].id)
  m.observe(s,'我不喜欢长篇解释')
  assert(!m.prompt(s).includes('长篇解释'))
  cmd('accept '+cmd('status').facts[1].id)
  assert.equal(cmd('status').facts.filter(x=>x.confirmed).length,1)
  assert(m.prompt(s).includes('不喜欢长篇解释'))
})
test('跳过的资料不重复送给模型',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 经济学');cmd('note 经济学故事')
  let calls=0
  const model=async()=>{calls++;return {pick:-1}}
  await run({model});cmd('now');await run({model})
  assert.equal(calls,1)
})
test('内部笔记摘要含连续数字时不误拒绝关联引用',t=>{
  const {cmd}=setup(t)
  assert.match(cmd('note 关联 见闻-01234567890123ab.md'),/^笔记/)
  assert.throws(()=>cmd('note 关联 见闻-01234567890123ab.md 13800000000'))
})

const hypothesis='间隔练习提升回忆率'
const taggedNote=(side,text)=>'note 命题：'+hypothesis+'｜'+side+'｜'+text
const offline={model:async()=>null}
test('双向证据、追问、源文删除及清除',async t=>{
  const {cmd,run,m,s}=setup(t)
  cmd('seed 间隔练习')
  cmd(taggedNote('支持','甲班隔日回忆成绩提高'))
  await run(offline)
  assert.equal(cmd('views')[0].status,'仅有支持')
  const f=cmd(taggedNote('反例','乙班隔日回忆成绩降低'))
  cmd('now');await run(offline)
  const [r]=cmd('views 间隔练习')
  assert.equal(r.status,'证据冲突')
  assert.equal(r.notes.length,2)
  cmd('seed 文学,间隔练习')
  cmd('note 文学的观察记录')
  cmd('note 间隔练习需要控制测试难度')
  cmd('now')
  let context
  await run({model:async x=>{context=x;return {pick:0,draft:'新一轮比较实验'}}})
  assert.equal(context.topic,'间隔练习')
  assert.equal(context.investigation.status,'证据冲突')
  const root=m.open(s).lib().root
  assert.match(fs.readFileSync(join(root,cmd('status').draft),'utf8'),/暂缓结论/)
  fs.unlinkSync(join(root,f))
  const [after]=cmd('views')
  assert.equal(after.stale,1)
  assert.equal(after.status,'仅有支持')
  cmd('clearview 间隔练习')
  assert.deepEqual(cmd('views'),[])
})
test('模型虚构的摘录不能充当证据',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 间隔练习')
  cmd('note 间隔练习的测试方案')
  await run({model:async()=>({pick:0,claim:hypothesis,side:'支持',quote:'测试之后成绩提高了'})})
  assert.equal(cmd('views')[0].status,'等待材料')
})
test('同一摘录在不同笔记重复出现只计一次，重复草稿不另存',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 间隔练习')
  for(const name of ['甲','乙']){
    cmd('note 间隔练习'+name+'班记录：上周回忆成绩提升')
    cmd('now')
    await run({model:async()=>({pick:0,claim:hypothesis,side:'支持',quote:'上周回忆成绩提升',draft:'回忆与间隔的观察'})})
  }
  assert.equal(cmd('views')[0].yes,1)
  assert.equal(cmd('journal')[1].verdict,'重复草稿')
})
test('外部标题不纳入论据，调查内容不传给网页适配器',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 间隔练习')
  cmd(taggedNote('支持','甲班回忆成绩有所提高'))
  await run(offline)
  cmd('sources bili');cmd('now')
  let payload,args
  await run({visit:async(...a)=>{args=a;return {rule:0,items:[{title:'间隔练习测试成绩下降',url:'https://www.bilibili.com/video/BV123'}]}},model:async x=>{payload=x;return {pick:0,claim:hypothesis,side:'反例',quote:'间隔练习测试成绩下降'}}})
  assert.deepEqual(args,['bili','间隔练习',0])
  assert.equal(payload.investigation,null)
  assert.equal(cmd('views')[0].no,0)
})
test('模型处理期间原文被修改时中止记忆写入',async t=>{
  const {cmd,m,s,run}=setup(t)
  cmd('seed 间隔练习')
  const file=cmd(taggedNote('支持','甲班回忆成绩有所提高'))
  const result=await run({model:async()=>{
    fs.writeFileSync(join(m.open(s).lib().root,file),'已更正')
    return {pick:0}
  }})
  assert.match(result,/原资料已改变/)
  assert.deepEqual(cmd('views'),[])
  assert.equal(cmd('status').history,0)
})

test('动机模式分轮阅读、创作、提示与暂停，不重复推送',async t=>{
  const {cmd,run,m,s}=setup(t)
  cmd('drive on');cmd('note 经济学研究中的选择成本')
  cmd('schedule 15 12')
  const before=cmd('status').used
  assert.equal(cmd('plan').candidate.action,'阅读')
  assert.equal(cmd('status').used,before)
  const actions=[]
  for(let i=0;i<4;i++){
    cmd('now')
    await run(offline)
    actions.push(cmd('steps').at(-1).action)
    if(!i)assert.equal(cmd('status').draft,undefined)
  }
  assert.deepEqual(actions,['阅读','创作','交流','暂停'])
  assert.equal(cmd('status').used,3)
  assert.equal(cmd('inbox')[0].current,true)
  assert(m.prompt(s).includes('收件箱'))
  cmd('ack')
  assert.equal(cmd('plan').candidate.action,'暂停')
  assert.deepEqual(cmd('inbox'),[])
})
test('目标只影响本地排序，计划不消耗调用或自动授权网络',async t=>{
  const {cmd,p,s,run}=setup(t)
  p.write(s,'goal','完成文学读书笔记')
  cmd('drive on');cmd('note 经济学案例');cmd('note 文学概论')
  assert.equal(cmd('plan').candidate.topic,'文学')
  cmd('sources bili');cmd('revoke 文学');cmd('revoke 经济学')
  assert.match(await run({visit:async()=>{throw Error('不应访问')}}),/暂停/)
  assert.equal(cmd('status').used,0)
})
test('预算用尽后禁止强制追加创作',async t=>{
  const {cmd,run}=setup(t)
  cmd('drive on');cmd('note 经济学案例');cmd('schedule 15 1')
  await run(offline);cmd('now')
  assert.equal(cmd('plan').remaining,0)
  assert.match(await run(offline),/预算/)
  assert.equal(cmd('steps').length,1)
})
test('删除素材后不再安排创作',async t=>{
  const {cmd,m,s,run}=setup(t)
  cmd('drive on')
  const file=cmd('note 经济学案例')
  await run(offline)
  fs.unlinkSync(join(m.open(s).lib().root,file))
  assert.equal(cmd('plan').candidate.action,'暂停')
})
test('已知冲突优先思考一次，现有证据不循环复盘',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 间隔练习')
  for(const [side,text] of [['支持','第一组成绩明显提高'],['反例','第二组成绩明显降低']]){
    cmd(taggedNote(side,text));cmd('now');await run(offline)
  }
  cmd('drive on');cmd('now')
  assert.equal(cmd('plan').candidate.action,'思考')
  assert.match(await run(offline),/^思考-/)
  assert.equal(cmd('plan').candidate.action,'暂停')
})
test('四份素材触发整理，原笔记保持不变',async t=>{
  const {cmd,run,m,s}=setup(t)
  cmd('seed 经济学');cmd('drive on');cmd('schedule 15 20')
  for(let i=0;i<4;i++)cmd('note 经济学材料'+i)
  const l=m.open(s).lib(),files=fs.readdirSync(l.root).map(f=>[f,l.digest(f)])
  for(let i=0;i<14;i++){
    cmd('now');await run(offline)
    if(cmd('steps').at(-1).action==='整理')break
  }
  assert.equal(cmd('steps').at(-1).action,'整理')
  assert.match(cmd('status').last,/^维护-/)
  for(const [f,d] of files)assert.equal(l.digest(f),d)
})
test('创作时只提供原始短片段，若原文变化则中止',async t=>{
  const {cmd,m,s,run}=setup(t)
  cmd('drive on')
  const file=cmd('note 经济学研究'+'材料'.repeat(150))
  await run(offline);cmd('now')
  let request
  const r=await run({model:async data=>{
    request=data
    fs.writeFileSync(join(m.open(s).lib().root,file),'更新了')
    return {pick:0,draft:'新稿件'}
  }})
  assert.equal(request.action,'创作')
  assert(request.choices[0].length<=180)
  assert.match(r,/原资料已改变/)
  assert.equal(cmd('status').draft,undefined)
})
test('公开来源连续空转两次后冷却，恢复后重新尝试',async t=>{
  const {cmd,run}=setup(t)
  cmd('sources bili');cmd('drive on');cmd('schedule 15 12')
  let count=0
  const visit=async()=>{count++;return {rule:0,items:[]}}
  const at=Date.UTC(2026,0,1)
  for(const i of [0,15,30])await run({visit,now:at+i*60000})
  assert.equal(count,2)
  assert.equal(cmd('status').used,2)
  assert.equal(cmd('steps').at(-1).action,'暂停')
  await run({visit,now:at+45*60000})
  assert.equal(count,3)
})

test('自传默认关闭，开启前不补造经历，停用后不记录',async t=>{
  const {cmd,run}=setup(t)
  cmd('note 经济学研究案例');await run(offline)
  assert.throws(()=>cmd('timeline'))
  cmd('life on')
  assert.deepEqual(cmd('timeline'),[])
  cmd('life off');cmd('rate +');cmd('life on')
  assert.deepEqual(cmd('timeline'),[])
  assert.deepEqual(cmd('ideas'),[])
})
test('自动复盘仅在有效事件达到阈值时发生，反馈可追溯、可撤回',async t=>{
  const {cmd,run,m,s}=setup(t)
  cmd('life on');cmd('period 2')
  cmd('note 经济学案例');await run(offline)
  assert.equal(cmd('status').life.pending,1)
  cmd('rate +')
  const state=cmd('status').life
  assert.equal(state.pending,0)
  assert.match(state.last.file,/^自传-/)
  const text=fs.readFileSync(join(m.open(s).lib().root,state.last.file),'utf8')
  assert.match(text,/经济学 3 → 4/)
  assert.match(text,/经济学 4 → 5/)
  assert.equal(cmd('why 经济学').events.length,2)
  cmd('undo')
  assert.equal(cmd('why 经济学').weight,4)
  assert.equal(cmd('why 经济学').events.length,1)
  assert.equal(cmd('timeline').at(-1).reverts,2)
  cmd('undo')
  assert.deepEqual(cmd('ideas'),[])
})
test('用户自述和模型输出不能自动转为共同经历，手动标记不回灌',async t=>{
  const {cmd,run,m,s}=setup(t)
  cmd('life on');cmd('learn on')
  m.observe(s,'我喜欢经济学')
  cmd('note 经济学案例');await run({model:async()=>({pick:0,reason:'我们一起去过海边',draft:'一起去海边'})})
  assert.equal(cmd('reflect').shared,0)
  const {file}=cmd('together 一起讨论经济学与旅行预算')
  assert.equal(cmd('reflect').shared,1)
  assert(!m.prompt(s).includes('旅行预算'))
  assert(!m.open(s).lib().find('经济学',true).some(x=>/^(共记|自传)-/.test(x.file)))
  fs.unlinkSync(join(m.open(s).lib().root,file))
  assert.equal(cmd('reflect').shared,0)
  assert.equal(cmd('timeline').at(-1).current,false)
})
test('候选目标不自动激活，明确采纳后只创建一次',async t=>{
  const {cmd,p,s,run}=setup(t)
  cmd('life on');cmd('note 经济学测试');await run(offline)
  const [idea]=cmd('ideas')
  assert.equal(p.status(s).goals.length,0)
  assert.deepEqual(idea.refs,[1])
  cmd('adopt '+idea.id)
  assert.equal(p.status(s).goals[0].body,idea.body)
  assert.throws(()=>cmd('adopt '+idea.id))
  assert.equal(p.status(s).goals.length,1)
})
test('修改原始材料后旧目标失效，历史保留修改标记',async t=>{
  const {cmd,run,m,s}=setup(t)
  cmd('life on');const f=cmd('note 经济学材料');await run(offline)
  const [idea]=cmd('ideas')
  fs.writeFileSync(join(m.open(s).lib().root,f),'经济学已经改稿')
  assert.throws(()=>cmd('adopt '+idea.id))
  assert.equal(cmd('timeline')[0].current,false)
  assert.deepEqual(cmd('why 经济学').events,[])
})
test('拒绝候选不创建目标，自传按目录隔离',async t=>{
  const {cmd,m,p,s,n,run,root}=setup(t)
  cmd('life on');cmd('note 经济学记录');await run(offline)
  const [idea]=cmd('ideas')
  cmd('dismiss '+idea.id)
  assert.deepEqual(cmd('ideas'),[])
  assert.deepEqual(p.status(s).goals,[])
  const other={header:{cwd:join(root,'project2')}}
  n(other,'bind',root)
  m.command(other,'on');m.command(other,'life on')
  assert.deepEqual(m.command(other,'timeline'),[])
})
test('重复标记只计一次，新增兴趣可以查到来源',async t=>{
  const {cmd,run}=setup(t)
  cmd('life on');cmd('together 一起整理图书清单')
  assert.equal(cmd('together 一起整理图书清单').duplicate,true)
  cmd('note 经济学记录')
  await run({model:async()=>({pick:0,topic:'社会心理学',voice:2})})
  assert.match(cmd('why 社会心理学').events[0].delta[0],/无 → 2/)
  assert.equal(cmd('reflect').shared,1)
})

test('同文折叠，保留反例与不同数字，原始文件完整',t=>{
  const {cmd,m,s}=setup(t)
  const dir=m.open(s).lib().root
  const a='命题：经济学教育提高收入｜支持｜样本平均收入增长2%'
  for(let i=0;i<40;i++)fs.writeFileSync(join(dir,'a'+i+'.md'),a)
  fs.writeFileSync(join(dir,'b.md'),a.replace('2%','3%'))
  fs.writeFileSync(join(dir,'c.md'),a.replace('支持','反例').replace('增长','降低'))
  assert.equal(cmd('catalog').duplicates,39)
  const hits=cmd('find 经济学')
  assert.equal(hits.length,3)
  assert(hits.some(x=>x.snippet.includes('反例')))
  assert.equal(cmd('copies a3.md').copies,40)
  assert.equal(fs.readdirSync(dir).length,42)
  assert.equal(fs.readFileSync(join(dir,'a0.md'),'utf8'),a)
})
test('归档和恢复按内容分组，跨重命名保留，修改正文重置',t=>{
  const {cmd,m,s}=setup(t)
  const dir=m.open(s).lib().root
  for(const f of ['1.md','2.md'])fs.writeFileSync(join(dir,f),'经济学研究对象')
  cmd('archive 1.md');fs.renameSync(join(dir,'1.md'),join(dir,'3.md'))
  assert.deepEqual(cmd('find 经济学'),[])
  assert.equal(cmd('all 经济学')[0].mode,'archive')
  cmd('restore 3.md')
  assert.equal(cmd('find 经济学')[0].copies,2)
  cmd('archive 3.md')
  fs.writeFileSync(join(dir,'2.md'),'经济学新研究')
  assert.equal(cmd('find 经济学')[0].file,'2.md')
})
test('到期素材不再安排创作，来源恢复有效，过期日期严格校验',async t=>{
  const {cmd,run}=setup(t)
  cmd('drive on');const f=cmd('note 经济学案例分析')
  await run(offline)
  assert.equal(cmd('plan').candidate.action,'创作')
  assert.throws(()=>cmd('expire 2025-02-29 '+f))
  cmd('expire 2000-01-01 '+f)
  assert.equal(cmd('catalog').expired,1)
  assert.equal(cmd('plan').candidate.action,'暂停')
  cmd('restore '+f)
  assert.equal(cmd('plan').candidate.action,'创作')
})
test('撤回归档后反例再次计入冲突，历史证据未删除',async t=>{
  const {cmd,run}=setup(t)
  cmd('seed 间隔练习')
  cmd(taggedNote('支持','甲班隔日回忆成绩提高'))
  await run(offline)
  const f=cmd(taggedNote('反例','乙班隔日回忆成绩降低'))
  cmd('now');await run(offline)
  cmd('archive '+f)
  assert.equal(cmd('views')[0].inactive,1)
  assert.equal(cmd('views')[0].status,'仅有支持')
  cmd('restore '+f)
  assert.equal(cmd('views')[0].status,'证据冲突')
})
test('主题交叉统计去重，整理笔记不自动回灌',t=>{
  const {cmd,m,s}=setup(t)
  const dir=m.open(s).lib().root
  const f=cmd('note 命题：经济学与文学｜支持｜有共同的方法')
  fs.copyFileSync(join(dir,f),join(dir,'另一份.md'))
  cmd('note 命题：经济学与文学｜反例｜研究方式并不相同')
  const g=cmd('links')
  assert.equal(g.pairs[0].count,2)
  assert.equal(g.conflicts.length,1)
  const report=cmd('weave')
  assert.match(report.file,/^整理-/)
  assert.deepEqual(cmd('links'),g)
  assert.equal(cmd('weave').file,report.file)
})
test('旧文降权和置顶，重建后保留权重，跨项目策略不共享',t=>{
  const {cmd,m,n,s,root}=setup(t)
  const dir=m.open(s).lib().root
  const f=cmd('note 经济学老资料'),other=cmd('note 经济学新资料')
  fs.utimesSync(join(dir,f),new Date(0),new Date(0))
  assert.equal(cmd('find 经济学')[0].file,other)
  cmd('pin '+f);cmd('reindex')
  assert.equal(cmd('find 经济学')[0].file,f)
  const second={header:{cwd:join(root,'other')}}
  n(second,'bind',root);m.command(second,'on')
  m.command(second,'note 经济学老资料')
  assert.equal(m.command(second,'catalog').pinned,0)
})
test('改名与同文副本不触发再次学习',async t=>{
  const {cmd,m,s,run}=setup(t)
  const dir=m.open(s).lib().root
  cmd('seed 经济学')
  const f=cmd('note 经济学测试材料')
  await run(offline)
  fs.renameSync(join(dir,f),join(dir,'改名.md'))
  cmd('now');await run(offline)
  assert.equal(cmd('status').seen,1)
})

import {fixture} from './arena.js'
test('只评估不部署。启用后标题加权生效，出现单题退步立即回滚',t=>{
  const x=setup(t),{cmd}=x
  const [first]=fixture(x)
  const dry=cmd('audit')
  assert.equal(dry.active,'base')
  assert.equal(dry.result.heading.hold.ok,3)
  assert.equal(cmd('find '+first.q)[0].file,first.first)
  assert.equal(cmd('tune on').active,'heading')
  assert.equal(cmd('find '+first.q)[0].file,first.file)
  const dir=x.m.open(x.s).lib().root
  fs.writeFileSync(join(dir,'aNew.md'),'# 原始记录\n货币政策')
  fs.writeFileSync(join(dir,'zNew.md'),'# 货币政策\n无关索引')
  const {report}=cmd('hold 货币政策 | aNew.md')
  assert.equal(report.active,'base')
  assert.match(report.decision,/回滚/)
  assert.equal(cmd('metrics').auto,false)
  assert.equal(cmd('find '+first.q)[0].file,first.first)
})
test('跨组重复标签、相同副本及样本不足均不得启用',t=>{
  const x=setup(t),{cmd}=x
  const [a]=fixture(x,3)
  assert.throws(()=>cmd('hold '+a.q+' | '+a.file))
  assert.throws(()=>cmd('hold 其他名称 | '+a.file))
  assert.equal(cmd('tune on').active,'base')
  assert.equal(cmd('cases').length,3)
  assert(!JSON.stringify(cmd('status')).includes(a.q))
})
test('题库新增后验证集退步不部署，不以总分掩盖退步',t=>{
  const x=setup(t)
  fixture(x,7,[5])
  const r=x.cmd('tune on')
  assert.equal(r.active,'base')
  assert.equal(r.result.heading.losses.length,1)
  assert.equal(r.decision,'验证未通过')
})
test('材料改变后后台复评回滚，不扣模型或浏览预算',async t=>{
  const x=setup(t),{cmd,m,s,run}=x
  const [a]=fixture(x)
  cmd('tune on')
  fs.writeFileSync(join(m.open(s).lib().root,a.file),'已重写')
  let calls=0
  await run({now:cmd('metrics').next+1,model:async()=>calls++,visit:async()=>calls++})
  const r=cmd('metrics')
  assert.equal(r.active,'base')
  assert.equal(r.last.stale.length,1)
  assert.equal(calls,0)
  assert.equal(cmd('status').used,undefined)
})
test('无答案题测量误召回，严格规则不影响置顶和基线',t=>{
  const x=setup(t),{cmd}=x
  const dir=x.m.open(x.s).lib().root
  const tags=['水力','核能','发电','创业','历史','文学']
  for(const [i,tag] of tags.entries()){
    fs.writeFileSync(join(dir,'t'+i+'.md'),tag+'资料')
    cmd((i<3?'train ':'hold ')+tag+'特殊关键词 | NONE')
  }
  const r=cmd('tune on')
  assert.equal(r.active,'strict')
  assert.equal(r.result.base.hold.falseHits.count,3)
  assert.equal(r.result.strict.hold.falseHits.count,0)
  assert.deepEqual(cmd('find 核能特殊关键词'),[])
  cmd('pin t1.md')
  assert.equal(cmd('find 核能特殊关键词')[0].file,'t1.md')
  assert.equal(cmd('tune off').active,'base')
})
test('运行计数只记录实际调度，不把模拟模型请求当成金额',async t=>{
  const {cmd,run}=setup(t)
  cmd('note 经济学示例')
  await run({model:async()=>({pick:0})})
  await run()
  assert.deepEqual(cmd('metrics').rounds,{rounds:1,requests:1,pages:0,retained:1,failed:0})
})
