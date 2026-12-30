import {growthEngine} from './growth.mjs'
import {simulate} from './style-replay.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('90 synthetic days, repeated reversal, persistence and expiry',()=>{
 const log=simulate(growthEngine)
 for(let i=0;i<60;i++)assert.match(log[i],i%10===0?/保持/:i%20<10?/先给/:/先讲/)
 assert.match(log[71],/先讲/)
 assert.match(log[72],/保持/)
})
test('undo each feedback reverses style without touching interests',()=>{
 const s={},at=i=>growthEngine(s,'123456',i*86400000)
 at(0).ownerInput('开启人格成长')
 for(let i=0;i<10;i++)at(i).ownerInput('少讲理论')
 at(10).ownerInput('多讲理论')
 at(10).ownerInput('多讲理论')
 assert.match(at(10).prompt(),/保持原有表达/)
 at(11).ownerInput('多讲理论')
 assert.match(at(11).prompt(),/先讲原理/)
 at(11).ownerInput('撤销上次成长')
 assert.match(at(11).prompt(),/保持原有表达/)
 at(11).ownerInput('撤销上次成长')
 assert.match(at(11).prompt(),/先给短例子/)
 assert.deepEqual(at(11).view().topics,[])
})
test('same day correction supersedes first vote, retried input and JSON restart preserve undo order',()=>{
 let s={}
 const at=i=>growthEngine(s,'123456',i*86400000)
 at(0).ownerInput('开启人格成长')
 at(0).ownerInput('少讲理论')
 at(1).ownerInput('少讲理论')
 at(1).signal('文学',1)
 for(let i=0;i<100;i++)at(1).ownerInput('多讲理论')
 s=JSON.parse(JSON.stringify(s))
 assert.equal(at(1).view().feedbackDays,2)
 assert.match(at(1).prompt(),/保持原有表达/)
 at(1).ownerInput('撤销上次成长')
 assert.match(at(1).prompt(),/先给短例子/)
 assert.equal(at(1).view().topics.length,1)
 at(1).ownerInput('撤销上次成长')
 assert.equal(at(1).view().topics.length,0)
})
