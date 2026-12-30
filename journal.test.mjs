import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {prepare} from './belief-fixture.mjs'
import {replay} from './contract.mjs'
async function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'journal-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const {book,name}=await prepare(root)
 book.accept(name,book.inspect(name).token,'合成核对结果')
 book.withdraw('reading',1,'撤回合成结论')
 const dir=path.join(root,fs.readdirSync(root).find(n=>n.startsWith('.qq-views-')))
 return {root,book,dir}
}
test('removed withdrawal cannot silently release previous claim after restart',async t=>{
 const {root,book,dir}=await setup(t)
 const f=path.join(dir,'reading.000002.json'),original=fs.readFileSync(f)
 fs.unlinkSync(f)
 assert.match((await replay(root))[0].body,/暂不可读/)
 assert.throws(()=>book.withdraw('reading',1,'再次撤回结论'))
 const restore=()=>execFileSync(process.execPath,[path.join(import.meta.dirname,'beliefs.mjs'),root,'recover-withdrawal','reading'],{env:{...process.env,DSH_VIEW_OWNER:'123456'},stdio:'pipe'})
 restore()
 assert.deepEqual(fs.readFileSync(f),original)
 assert.match((await replay(root))[0].body,/已撤回/)
 assert.throws(restore)
})
test('missing confirmation is never automatically reactivated',async t=>{
 const {book,dir}=await setup(t)
 book.restore('reading',1,2,'再次核对样本')
 fs.unlinkSync(path.join(dir,'reading.000003.json'))
 assert.throws(()=>book.recoverWithdrawal('reading'),/撤回/)
 assert.throws(()=>book.report('reading'))
})
test('missing or corrupt receipt fails closed',async t=>{
 const {root,book}=await setup(t)
 const dir=path.join(root,fs.readdirSync(root).find(n=>n.startsWith('.qq-audit-')))
 const f=path.join(dir,'reading.000002.json')
 fs.appendFileSync(f,'!')
 assert.throws(()=>book.read('reading'))
 fs.unlinkSync(f)
 assert.throws(()=>book.read('reading'))
})
test('legacy records remain readable and new withdrawal is audited',async t=>{
 const {root,dir,book}=await setup(t)
 const {createHash}=await import('node:crypto')
 const file=path.join(dir,'reading.000001.json')
 const {audited,digest,...entry}=JSON.parse(fs.readFileSync(file))
 const hash=createHash('sha256').update(JSON.stringify(entry)).digest('hex')
 fs.writeFileSync(file,JSON.stringify({...entry,digest:hash}))
 fs.unlinkSync(path.join(dir,'reading.000002.json'))
 fs.rmSync(path.join(root,fs.readdirSync(root).find(n=>n.startsWith('.qq-audit-'))),{recursive:true})
 assert.match(book.report('reading'),/两个样本/)
 book.withdraw('reading',1,'旧记录升级撤回')
 assert.equal(book.read('reading')[1].audited,1)
})
