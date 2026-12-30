import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {repair} from './repair.mjs'
const root=import.meta.dirname
test('known old fault reproduced, current module passes all cases, extra veto rejects',async()=>{
 const r=await repair(root)
 assert.equal(r.baseline.opposing,false)
 assert.equal(r.candidate.opposing,true)
 assert.equal(r.status,'当前版本已修复')
 assert.equal((await repair(root,null,()=>false)).status,'拒绝候选')
})
test('unrecognized input is never imported, diagnostic result omits paths and raw source',async t=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'demo-private-'))
 t.after(()=>fs.rmSync(d,{recursive:true,force:true}))
 fs.copyFileSync(path.join(root,'study.mjs'),path.join(d,'study.mjs'))
 fs.writeFileSync(path.join(d,'routine.mjs'),"throw Error('personal content')")
 const dest=path.join(d,'output')
 assert.deepEqual(await repair(d,dest),{status:'拒绝未知源码'})
 assert.ok(!fs.existsSync(dest))
})
