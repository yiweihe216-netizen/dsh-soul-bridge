import test from 'node:test'
import assert from 'node:assert/strict'
import {growthEngine} from './growth.mjs'
const start=Date.parse('2026-01-01T01:00:00Z')
function setup(){
 const s={}
 const g=(d,owner='a')=>growthEngine(s,owner,start+d*86400000)
 g(0).ownerInput('开启人格成长')
 const act=(d,sign)=>g(d).signal('文学',sign,sign>0?'发现新视角':'内容重复')
 for(let d=0;d<3;d++)act(d,1)
 act(3,-1)
 return {s,g,act}
}
test('conflict overrides an older majority and cannot be settled by user feedback',()=>{
 const {g}=setup()
 assert.equal(g(3).view().topics[0].score,2)
 assert.equal(g(3).bias('文学'),0)
 for(let d=4;d<=6;d++){g(d).ownerInput('少讲理论');g(d).discovery('文学','id'+d)}
 assert.equal(g(6).review('文学').confirmations,0)
 assert.equal(g(6).review('文学').state,'等待复核')
 assert.equal(g(6,'other').review('文学'),null)
})
test('independent days, reopen persistence and reversal by undo',()=>{
 const {g,act,s}=setup()
 act(4,-1);act(4,-1)
 assert.equal(g(4).review('文学').confirmations,1)
 act(5,-1)
 const copy=growthEngine(structuredClone(s),'a',start+5*86400000)
 assert.equal(copy.bias('文学'),-4)
 assert.equal(copy.review('文学').evidence.at(-1).reason,'内容重复')
 g(5).ownerInput('撤销上次成长')
 assert.equal(g(5).bias('文学'),0)
 assert.equal(g(5).review('文学').confirmations,1)
 g(5).forget('文学')
 assert.equal(g(5).review('文学'),null)
})
test('positive reversal requires two further signals',()=>{
 const {g,act}=setup()
 act(4,1);act(5,1)
 assert.equal(g(5).bias('文学'),0)
 act(6,1);assert.equal(g(6).bias('文学'),4)
})
test('timeout, renewed evidence, pause, owner isolation',()=>{
 const {g,act}=setup()
 assert.equal(g(18).review('文学').state,'暂缓判断')
 act(19,-1);act(20,-1);act(21,-1)
 assert.equal(g(21).bias('文学'),-4)
 g(22).ownerInput('暂停人格成长')
 assert.equal(g(22).review('文学'),null)
 assert.equal(g(22).prompt(),'')
})
test('arbitrary reason string not stored, no inference from searches',()=>{
 const {s,g}=setup()
 g(5).signal('科学',1,'sensitive free text')
 g(6).discovery('科学','urlhash')
 assert.equal(g(6).review('科学'),null)
 assert.ok(!JSON.stringify(s).includes('sensitive free text'))
})
test('regular observations outlive the original review window',()=>{
 const {act,g}=setup()
 for(let i=4;i<=35;i++)act(i,-1)
 assert.equal(g(35).review('文学').direction,-1)
})
