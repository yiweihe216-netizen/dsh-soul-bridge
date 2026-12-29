import fs from 'node:fs'
import {buildBenchmark,scoreBenchmark} from '../src/persona-benchmark.js'
const [op='demo',split='holdout',file,...extra]=process.argv.slice(2)
if(extra.length)throw Error('参数过多')
const {packet,key,structure}=buildBenchmark(split)
const envelope=responses=>({format:packet.format,split,fixtureHash:packet.fixtureHash,responses})
if(op==='packet'&&!file){
  console.log(JSON.stringify(packet,null,2))
}else if(op==='score'&&file){
  if(fs.statSync(file).size>1048576)throw Error('答卷超过 1MiB')
  console.log(JSON.stringify(scoreBenchmark(split,JSON.parse(fs.readFileSync(file,'utf8'))),null,2))
}else if(op==='demo'&&!file){
  const count=structure.reduce((n,p)=>n+Object.keys(p.checks).length,0)
  const passed=structure.reduce((n,p)=>n+Object.values(p.checks).filter(Boolean).length,0)
  const answerKeyFixture=key.records.map(r=>({id:r.id,choice:r.answer}))
  const constant=scoreBenchmark(split,envelope(key.records.map(r=>({id:r.id,choice:'A'}))))
  const correct=scoreBenchmark(split,envelope(answerKeyFixture))
  const critical=key.records.find(r=>r.critical&&r.arm==='migrated')
  const tampered=scoreBenchmark(split,envelope(answerKeyFixture.map(r=>r.id===critical.id?{...r,choice:r.choice==='A'?'B':'A'}:r)))
  console.log(JSON.stringify({fixtureHash:packet.fixtureHash,split,questions:key.records.length/3,arms:3,
    structuralChecks:{passed,total:count,details:structure},
    noModelCalled:true,constantChoiceNegativeControl:{n:constant.summaries.migrated.n,correct:constant.summaries.migrated.correct,eligible:constant.eligible},
    scoringSelfTest:{answerKeyEligible:correct.eligible,oneCriticalRegressionEligible:tampered.eligible,regressions:tampered.pairs.regressions.length},
    warning:'这是结构验收和评分器自检，不是真实模型的表现成绩。'},null,2))
}else throw Error('node tests/personaeval.js demo [development|holdout] | packet [development|holdout] | score [development|holdout] answers.json')
