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
 n(s,'bind',cwd);cmd('on');cmd('seed 经济学');cmd('sources local');cmd('schedule 15 12')
 const {id}=cmd('status')
 for(let i=0;i<8;i++)cmd('note 经济学案例编号'+i)
 for(let i=0;i<8;i++)await cycle(file,id,{now:Date.UTC(2026,1,1,i),model:async()=>null})
 const topics=Array.from({length:8},(_,i)=>({name:'题材'+i,weight:3}))
 const v={topics,cycles:0},history=[]
 for(;v.cycles<32;v.cycles++){
   const name=choose(v,'题材0')
   v.lastTopic=name; history.push(name)
   const topic=topics.find(t=>t.name===name)
   topic.weight=Math.min(topic.weight+1,9)
   topic.lastSelected=v.cycles+1
 }
 console.log(JSON.stringify({notes:cmd('status').seen,topics:new Set(history).size,history}))
}finally{db.close();fs.rmSync(cwd,{recursive:true,force:true})}
