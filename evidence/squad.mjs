import {DatabaseSync} from 'node:sqlite'
import crypto from 'node:crypto'
import fs from 'node:fs'
import {archive} from '../package/src/bridge.js'
import assert from 'node:assert/strict'
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const [file,split]=process.argv.slice(2)
const bytes=fs.readFileSync(file)
assert.equal(hash(bytes),JSON.parse(fs.readFileSync(new URL('./protocol.json',import.meta.url))).sha256)
const seen=new Set()
for(const a of JSON.parse(bytes).data){
 const article=hash(a.title)
 const part=parseInt(article.slice(0,2),16)%2?'validation':'calibration'
 for(const p of a.paragraphs){
  const tasks=p.qas.filter(q=>{
   const key=q.question.toLowerCase().replace(/[^a-z0-9]/g,'')
   if(!key||seen.has(key))return false
   seen.add(key);return split===part
  })
  if(!tasks.length)continue
  const db=new DatabaseSync(':memory:')
  const header={cwd:'/squad',agentPreset:'qq-girlfriend',chatKey:'private:111111',createdAt:1,id:'source'}
  const query={listSessions:async()=>[{header}],readSession:async()=>({session:header,events:[{type:'user/message',seq:0,data:{role:'user',source:{kind:'user'},content:[{type:'text',text:p.context}]}}]})}
  const api=archive(db,query,{id:'current',header:{...header,asOf:2}})
  const {added}=await api('apply',(await api('preview')).token)
  for(const q of tasks){
   const result=q.question.trim().length<2?{hits:[],evidence:{score:0,usable:false}}:await api('find',q.question)
   console.log(JSON.stringify({id:q.id,article,added,candidate:!!result.hits.length,score:result.evidence.score,pass:result.evidence.usable,truth:!q.is_impossible}))
  }
  db.close()
 }
}
