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
 async function add(side,text){
   const f=cmd('note 命题：间隔练习提升回忆率｜'+side+'｜'+text)
   cmd('now')
   await cycle(file,id,{model:async()=>null})
   return f
 }
 function show(label){
   const [r]=cmd('views')
   console.log(label,r.status,'支持',r.yes,'反例',r.no,'失效',r.stale)
   console.log(r.question)
   return r.status
 }
 console.log('虚构课堂材料，临时目录内运行，不调用模型或网络。')
 await add('支持','甲班隔日回忆成绩提高')
 const a=show('读入第一条材料')
 const f=await add('反例','乙班隔日回忆成绩降低')
 const b=show('读入相反材料')
 fs.unlinkSync(join(api.open(s).lib().root,f))
 const c=show('在临时目录删除第二篇原文后')
 if(a!=='仅有支持'||b!=='证据冲突'||c!=='仅有支持')throw Error('演示未达到预期')
 console.log('删除材料只改变可用记录，不证明命题成立。')
}finally{db.close();fs.rmSync(cwd,{recursive:true,force:true})}
