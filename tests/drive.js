import {DatabaseSync} from 'node:sqlite'
import {persona} from '../src/persona.js'
import {vault} from '../src/vault.js'
import {mind} from '../src/mind.js'
import {cycle,choose} from '../worker/cycle.mjs'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const cwd=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'replay-')))
const file=join(cwd,'demo.sqlite'),db=new DatabaseSync(file)
try{
 const p=persona(db),n=vault(db,p,null,'tui'),s={header:{cwd}},api=mind(db,p,n,'tui',file)
 const cmd=x=>api.command(s,x)
 n(s,'bind',cwd)
 for(const x of ['on','seed 间隔练习','sources local'])cmd(x)
 const {id}=cmd('status')
 cmd('drive on');cmd('schedule 15 12')
 cmd('note 间隔练习可以怎样设计一场对照实验')
 console.log('临时项目，不连接网络或模型。')
 const actions=[]
 for(let i=0;i<4;i++){
   cmd('now')
   const d=cmd('plan').candidate
   await cycle(file,id,{model:async()=>null})
   const step=cmd('steps').at(-1)
   actions.push(step.action)
   console.log(i+1,step.action,step.reason,'｜已使用',cmd('status').used,'轮')
   if(step.action!==d.action)throw Error('预览与执行不一致')
 }
 if(actions.join()!=='阅读,创作,交流,暂停')throw Error('演示结果异常')
 console.log('收件箱有',cmd('inbox').length,'条本地提示。即将清理临时项目。')
}finally{db.close();fs.rmSync(cwd,{recursive:true,force:true})}
