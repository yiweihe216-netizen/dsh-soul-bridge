import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
const read=n=>fs.readFileSync(path.join(import.meta.dirname,n),'utf8')
const parsed=n=>JSON.parse(read(n))
for(const [v,base] of [[36,process.argv[2]],[37,path.resolve(import.meta.dirname,'..')]]){
 for(const split of ['dev','holdout','free']){
  const out=execFileSync(process.execPath,[path.join(import.meta.dirname,'eval.mjs'),base,split],{encoding:'utf8'})
  assert.equal(out,read(v+'-'+split+'.json'))
  const {summary:s,rows}=JSON.parse(out)
  const resolved=rows.filter(r=>!r.transitions.at(-1).pending&&r.pred!=='A')
  console.log(v,split,'signal',s.n-s.abstain,'nonpending',resolved.length,'nonpending matches',resolved.filter(r=>r.truth===r.pred).length,'total',s.n)
 }
}
for(const name of ['development','holdout'])assert.deepEqual(parsed('long-'+name+'.json').rows,parsed('../semantics/long-'+name+'.json').rows)
const old=parsed('../semantics/36-holdout.json').summary,now=parsed('old-regression.json').summary
assert.ok(now.missed<=old.missed&&now.FP<=old.FP&&now.unknownDecisions<=old.unknownDecisions)
console.log('PASS deterministic results and unchanged long series')
