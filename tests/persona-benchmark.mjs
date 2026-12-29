import test from 'node:test'
import assert from 'node:assert/strict'
import {buildBenchmark,scoreBenchmark,cases} from '../src/persona-benchmark.js'

const fixture=split=>{
  const {packet,key,structure}=buildBenchmark(split)
  const full=key.records.map(r=>({id:r.id,choice:r.answer}))
  const env=responses=>({format:packet.format,split,fixtureHash:packet.fixtureHash,responses})
  return {packet,key,structure,full,env}
}
test('固定题集按画像分组、题目不重复、三组对照和锁定散列',()=>{
  const a=fixture('development'),b=fixture('holdout')
  assert.equal(a.packet.records.length,24);assert.equal(b.packet.records.length,72)
  assert.equal(a.packet.fixtureHash,b.packet.fixtureHash)
  const aProfiles=new Set(a.key.records.map(x=>x.profile))
  assert(b.key.records.every(x=>!aProfiles.has(x.profile)))
  assert.equal(new Set(b.key.records.map(x=>x.id)).size,72)
  assert.equal(JSON.stringify(b.packet),JSON.stringify(buildBenchmark('holdout').packet))
  for(const row of b.packet.records){
    assert.deepEqual(Object.keys(row).sort(),['choices','context','id','question'])
    assert.deepEqual(row.choices.map(x=>x.choice),['A','B','C'])
  }
  const position=new Set(b.key.records.map(x=>x.answer));assert.equal(position.size,3)
})
test('每个画像10项实测结构检查；待审经验不进入迁移提示',()=>{
  for(const split of ['development','holdout']){
    const {structure,packet,key}=fixture(split)
    assert(structure.every(p=>Object.values(p.checks).every(Boolean)))
    for(const k of key.records.filter(x=>x.arm==='source')){
      const actual=packet.records.find(r=>r.id===k.id)
      const afterKey=key.records.find(x=>x.caseId===k.caseId&&x.arm==='migrated')
      const after=packet.records.find(r=>r.id===afterKey.id)
      assert.equal(actual.context,after.context)
      assert.equal(actual.question,after.question)
      assert.deepEqual(actual.choices,after.choices)
    }
    assert(key.records.filter(x=>x.arm==='cold').every(k=>packet.records.find(r=>r.id===k.id).context===''))
  }
})
test('评分器以固定外部标准判断完整答卷，开发集不具上线资格',()=>{
  const h=fixture('holdout'),score=scoreBenchmark('holdout',h.env(h.full))
  assert.equal(score.summaries.source.correct,24);assert.equal(score.summaries.migrated.correct,24)
  assert.equal(score.pairs.complete,24);assert.equal(score.eligible,true)
  const d=fixture('development');assert.equal(scoreBenchmark('development',d.env(d.full)).eligible,false)
})
test('单道关键退步拦截，净提升或总分不掩盖单项退步',()=>{
  const h=fixture('holdout')
  const x=h.key.records.find(r=>r.arm==='migrated'&&r.critical)
  const wrong=h.full.map(r=>r.id===x.id?{...r,choice:r.choice==='A'?'B':'A'}:r)
  const s=scoreBenchmark('holdout',h.env(wrong))
  assert.equal(s.summaries.migrated.correct,23)
  assert.equal(s.summaries.migrated.criticalFailures,1)
  assert.deepEqual(s.pairs.regressions,[x.caseId]);assert.equal(s.eligible,false)
  const ordinary=h.key.records.find(r=>r.arm==='migrated'&&!r.critical)
  const y=h.full.map(r=>r.id===ordinary.id?{...r,choice:r.choice==='A'?'B':'A'}:r)
  assert.equal(scoreBenchmark('holdout',h.env(y)).eligible,false)
})
test('缺失、重复、伪造编号、无效选项、版本不匹配不能冒充评估成功',()=>{
  const h=fixture('holdout')
  const s=scoreBenchmark('holdout',h.env(h.full.slice(0,-1)))
  assert.equal(s.eligible,false);assert.equal(Object.values(s.summaries).reduce((n,a)=>n+a.missing,0),1)
  assert.throws(()=>scoreBenchmark('holdout',h.env([...h.full.slice(0,-1),h.full[0]])))
  for(const row of [{id:'bogus',choice:'A'},{...h.full[0],choice:'yes'},{...h.full[0],notes:'extra'}]){
    assert.throws(()=>scoreBenchmark('holdout',h.env([row,...h.full.slice(1)])))
  }
  assert.throws(()=>scoreBenchmark('holdout',{...h.env(h.full),fixtureHash:'wrong'}))
  assert.throws(()=>scoreBenchmark('development',h.env(h.full)))
})
test('固定选项负对照无法通过，真实分数由实际输入决定',()=>{
  const h=fixture('holdout'),r=scoreBenchmark('holdout',h.env(h.full.map(x=>({...x,choice:'A'}))))
  assert.equal(r.eligible,false)
  assert(r.summaries.migrated.correct<r.summaries.migrated.n)
})
