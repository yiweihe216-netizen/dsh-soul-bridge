import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {library} from '../src/mind.js'
const dir=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'soul65-')))
const db=new DatabaseSync(':memory:')
try{
  const l=library(db,dir)
  const note=(f,t)=>fs.writeFileSync(join(l.root,f+'.md'),t)
  for(let i=0;i<40;i++)note('A'+i,'命题：间隔练习提升回忆率｜支持｜甲班隔日成绩有所提高')
  note('B','命题：间隔练习提升回忆率｜反例｜乙班隔日成绩有所降低')
  note('C','间隔练习须控制样本构成')
  for(let i=0;i<500;i++)note('D'+i,'独立的普通笔记 '+i+' 讨论阅读、时间管理和工作进度。'.repeat(5))
  const start=performance.now()
  l.refresh()
  const build=performance.now()-start
  const r=l.find('间隔练习')
  const times=[]
  for(let i=0;i<30;i++){
    const t=performance.now()
    l.find('间隔练习')
    times.push(performance.now()-t)
  }
  times.sort((a,b)=>a-b)
  console.log(JSON.stringify({files:543,top:r.map(x=>x.file),distinct:new Set(r.map(x=>x.snippet)).size,counter:r.some(x=>x.snippet.includes('反例')),buildMs:Math.round(build),medianMs:+times[15].toFixed(2)}))
}finally{db.close();fs.rmSync(dir,{recursive:true,force:true})}
