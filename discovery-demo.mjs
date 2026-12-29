import {discoveryTick} from './discovery.mjs'
import {growthEngine} from './growth.mjs'
import {goalTick} from './goals.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'study-demo-'))
try{
 const now=Date.now(),state={},file=path.join(root,'history.jsonl')
 const engine=day=>growthEngine(state,'demo',now-day*86400000)
 engine(1).ownerInput('开启人格成长')
 engine(1).signal('文学',1);engine(0).signal('文学',1)
 fs.mkdirSync(path.join(root,'材料'))
 fs.writeFileSync(file,JSON.stringify({chatKey:'private:demo',at:now,origin:'tool',tool:'web_search',action:'search',ok:true,results:[
  {title:'文学鉴赏方法',url:'https://www.bilibili.com/video/av123456'},
  {title:'文学鉴赏方法的局限',url:'https://tieba.baidu.com/p/1234567'}]}))
 const run=()=>discoveryTick(root,state,'demo',file,now)
 const found=run()
 console.log('合成资料演示，未访问网络。')
 console.log(fs.readFileSync(path.join(root,'待核问题',found.name),'utf8').split('\n')[0])
 console.log('重复扫描 →',run().result)
 const evolve=()=>goalTick(root,state,'demo',now)
 console.log('核对前 →',evolve().result)
 const draft=path.join(root,'材料','example.md')
 fs.writeFileSync(draft,'# 文学鉴赏方法在什么条件下可能失效？\n支持 | demo_a | 虚构小组甲学习这种方法后表现改善。')
 console.log('模拟人工核对一条 →',evolve().to)
 fs.appendFileSync(draft,'\n反例 | demo_b | 虚构小组乙首次接触题材时表现下降。')
 const after=evolve()
 assert.equal(after.to,'证据冲突')
 console.log('模拟加入反例 →',after.to,'，下一步',after.task)
 console.log('待核问题',fs.readdirSync(path.join(root,'待核问题')).length,'份，研究草稿',fs.readdirSync(path.join(root,'持续研究')).length,'版。')
}finally{fs.rmSync(root,{recursive:true,force:true})}
