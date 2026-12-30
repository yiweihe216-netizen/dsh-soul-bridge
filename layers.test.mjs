import {prepare} from './belief-fixture.mjs'
import {beliefBook,plainViewReply} from './beliefs.mjs'
import {ownerProfile} from './profile.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
test('owner private adapter fragment and standalone CLI, withdrawal and changed evidence',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'layer-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const {book,name}=await prepare(root)
 book.accept(name,book.inspect(name).token,'确认样本记录')
 const fragment=fs.readFileSync(new URL('./adapt-qq.mjs',import.meta.url),'utf8').split('`    const viewRequest=')[1].split('    noteOwnerConfirmations(text)')[0]
 const run=new Function('plainViewReply','beliefBook','ownerProfile','event','process','sendToQq',`return (async()=>{const roleStore=new Map(),ownerId='123456',agentPreset='qq-girlfriend',chatKey='private:'+ownerId,text='查看分层认知 reading';const viewRequest=${fragment}})()`)
 const replies=[]
 for(const [user_id,message_type] of [[123456,'group'],[123457,'private'],[123456,'private']])
  await run(plainViewReply,beliefBook,ownerProfile,{user_id,message_type},{env:{DSH_QQ_VIEWS_DIR:root}},(k,v)=>replies.push(v))
 const cli=execFileSync(process.execPath,[path.join(import.meta.dirname,'beliefs.mjs'),root,'layers','reading'],{env:{...process.env,DSH_VIEW_OWNER:'123456'}}).toString().trim()
 assert.deepEqual(replies,[cli])
 assert.match(cli,/观点层 两个样本/)
 await prepare(root,2)
 assert.match(book.layers('reading'),/暂停使用/)
 book.withdraw('reading',1,'样本需要重审')
 assert.match(book.layers('reading'),/已撤回/)
})
