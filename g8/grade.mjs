import fs from 'node:fs'
import assert from 'node:assert/strict'
const jobs=JSON.parse(fs.readFileSync('g8/jobs.json'))
const data=JSON.parse(fs.readFileSync(0))
const gold=jobs.map(([direction,placement,x])=>x.map((_,i)=>i).sort((i,j)=>{
 if(x[i]===x[j])return i-j
 if(x[i]===null||x[j]===null)return (x[i]===null)===(placement==='FIRST')?-1:1
 return direction==='ASC'?x[i]-x[j]:x[j]-x[i]
}))
const score=rows=>gold.filter((v,i)=>JSON.stringify(rows[i])===JSON.stringify(v)).length
assert.deepEqual(data.after,gold)
assert.deepEqual(data.control,data.before);assert.deepEqual(data.withdrawn,data.before)
for(const rows of [data.before,data.after])for(const [i,row] of rows.entries())assert.deepEqual([...row].sort(),[...gold[i]].sort())
assert.ok(score(data.after)-score(data.before)>=2)
console.log(Object.fromEntries(['before','after','control','withdrawn'].map(k=>[k,score(data[k])])))
