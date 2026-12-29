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
 cmd('on');cmd('seed 间隔练习,教育');cmd('sources local')
 const l=api.open(s).lib()
 const a=cmd('note 命题：间隔练习提升回忆率｜支持｜教育实验甲班成绩提高')
 fs.copyFileSync(join(l.root,a),join(l.root,'第二份.md'))
 const b=cmd('note 命题：间隔练习提升回忆率｜反例｜教育实验乙班成绩降低')
 console.log('本地虚构样本。原文 3 篇，检索结果',cmd('find 间隔练习').length,'组')
 console.log('主题关联',cmd('links').pairs)
 const report=cmd('weave')
 console.log(fs.readFileSync(join(l.root,report.file),'utf8'))
 cmd('archive '+b)
 console.log('归档反例后，检索命中',cmd('find 间隔练习').length,'组')
 cmd('restore '+b)
 console.log('恢复后，检索命中',cmd('find 间隔练习').length,'组')
 if(cmd('catalog').duplicates!==1||cmd('links').conflicts.length!==1)throw Error('结果与预期不同')
 console.log('仅操作临时目录，不连接网络。演示结束。')
}finally{db.close();fs.rmSync(cwd,{recursive:true,force:true})}
