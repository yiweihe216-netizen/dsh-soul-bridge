import {DatabaseSync} from 'node:sqlite'
import {persona} from '../src/persona.js'
import {capsule} from '../src/capsule.js'
const source=new DatabaseSync(':memory:'),target=new DatabaseSync(':memory:')
try{
  const a=persona(source),b=persona(target),s={header:{cwd:'demo-source'}},t={header:{cwd:'demo-target'}}
  a.write(s,'core','青岚，先给结论，再核查证据')
  a.write(s,'goal','复现公开数据实验')
  const lesson=a.write(s,'lesson','先确认数据口径，再比较指标')
  a.write(s,'accept',String(lesson.id))
  const exp=capsule(source,a).command(s,'export-project'), dest=capsule(target,b)
  console.log('来源（虚构示例）：',JSON.stringify(exp.payload,null,2))
  const p=dest.command(t,'preview '+exp.token)
  console.log('目标预览：',JSON.stringify(p.plan,null,2))
  console.log('人工确认后模拟导入：',JSON.stringify(dest.command(t,'apply '+exp.token+' '+p.fingerprint),null,2))
  console.log('新身份：',b.status(t).core,'；活动经验数：',b.status(t).lessons.length,'（须人工确认）')
  const p2=dest.command(t,'preview '+exp.token)
  console.log('重复导入：',JSON.stringify(dest.command(t,'apply '+exp.token+' '+p2.fingerprint)))
  console.log('仅操作内存数据库；无网络、模型或支付调用。')
}finally{source.close();target.close()}
