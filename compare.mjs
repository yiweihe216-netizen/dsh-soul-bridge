import {repair} from './repair.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qq-compare-'))
try{
 const src=process.argv[2],out=path.join(tmp,'candidate')
 const file=path.join(src,'routine.mjs')
 const before=fs.readFileSync(file)
 assert.equal((await repair(src,out,()=>false)).status,'拒绝候选')
 assert.equal(fs.existsSync(out),false)
 assert.deepEqual(fs.readFileSync(file),before)
 console.log('PASS forced veto, no candidate exported; original unchanged')
 const r=await repair(src,out)
 assert.equal(r.status,'已生成候选')
 assert.deepEqual(fs.readFileSync(path.join(out,'routine.mjs')),fs.readFileSync(new URL('./routine.mjs',import.meta.url)))
 assert.equal((await repair(src,out)).status,'需全新候选目录')
 assert.deepEqual(fs.readFileSync(file),before)
 console.log('PASS candidate identical to release; existing output and previous version preserved')
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
