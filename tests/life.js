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
 cmd('life on');cmd('period 3')
 cmd('note 间隔练习的效果需要对照组验证')
 await cycle(file,id,{model:async()=>null})
 cmd('rate +')
 cmd('together 我们一起检查了这条演示记录')
 const state=cmd('status').life
 const l=api.open(s).lib()
 const report=fs.readFileSync(join(l.root,state.last.file),'utf8')
 console.log('离线演示 · 以下经历均为虚构样本。')
 console.log(report)
 if(cmd('why 间隔练习').weight!==5||p.status(s).goals.length)throw Error('自传验证失败')
 cmd('undo')
 console.log('撤回反馈后，权重恢复到',cmd('why 间隔练习').weight)
 console.log('没有启用候选目标，也没有连接网络。测试目录即将清理。')
}finally{db.close();fs.rmSync(cwd,{recursive:true,force:true})}
