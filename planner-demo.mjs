import {growthEngine} from './growth.mjs'
import {goalTick,researchControl} from './goals.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'planner-demo-'))
try{
 const folder=path.join(root,'材料')
 fs.mkdirSync(folder)
 const f=path.join(folder,'reading.md')
 fs.writeFileSync(f,'# 文学阅读有助于表达吗？\n支持 | demo_a | 虚构材料甲认为有帮助')
 const s={}
 const start=Date.now()-2*86400000
 growthEngine(s,'demo',start).ownerInput('开启人格成长')
 for(let d=0;d<2;d++)growthEngine(s,'demo',start+d*86400000).signal('文学',1)
 function status(){console.log(researchControl(root,s,'demo','查看研究进度').text.split('\n')[0])}
 status();goalTick(root,s,'demo');status()
 growthEngine(s,'demo').signal('文学',-1)
 console.log('兴趣转为',growthEngine(s,'demo').view().topics[0].trend)
 fs.appendFileSync(f,'\n反例 | demo_b | 虚构材料乙没有发现变化')
 status()
 researchControl(root,s,'demo','暂停专题 reading');status()
 researchControl(root,s,'demo','恢复专题 reading')
 goalTick(root,s,'demo');status()
 console.log('临时目录生成的草稿版本数',fs.readdirSync(path.join(root,'持续研究')).length)
}finally{fs.rmSync(root,{recursive:true,force:true})}
