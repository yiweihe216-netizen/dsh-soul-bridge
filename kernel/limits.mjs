import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {archive} from '../package/src/bridge.js'
const db=new DatabaseSync(':memory:')
const header={cwd:'/synthetic',agentPreset:'qq-41',chatKey:'private:1'}
const list=Array.from({length:80},(_,i)=>({header:{...header,id:String(i),createdAt:i}}))
const query={listSessions:async()=>list,readSession:async id=>({session:list[id].header,events:[{seq:1,type:'user/message',data:{role:'user',source:{kind:'user'},content:[{type:'text',text:'synthetic journal '+'.'.repeat(112000)+' end'}]}}]})}
const api=archive(db,query,{header,id:'live'})
const cache=db.prepare('pragma cache_size').get().cache_size
const {batch,added}=await api('apply',(await api('preview')).token)
assert.equal(added,80)
assert.equal(db.prepare('pragma cache_size').get().cache_size,cache)
const r=await api('find','Where is my synthetic journal?')
assert.equal(r.truncated,true)
assert.ok(['deadline','byte_limit'].includes(r.reason))
assert.deepEqual(r.hits,[])
assert.equal((await api('undo',batch)).removed,80)
assert.deepEqual(await api('audit'),{checked:0,errors:0,ready:true})
console.log('PASS 80 x 112KB, empty on',r.reason,'cache restored, delete and audit')
db.close()
