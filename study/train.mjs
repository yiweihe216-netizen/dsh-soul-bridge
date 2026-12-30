import fs from 'node:fs'
import {archive} from '../package/src/bridge.js'
import {DatabaseSync} from 'node:sqlite'
import crypto from 'node:crypto'
const src=fs.readFileSync('package/src/bridge.js','utf8')
const features=Function(src.slice(src.indexOf('const ignore='),src.indexOf('function grams'))+fs.readFileSync('study/features.txt','utf8')+';return features')()
const labels=new Map(fs.readFileSync('evidence/calibration.jsonl','utf8').trim().split('\n').map(JSON.parse).map(x=>[x.id,x.truth]))
const bytes=fs.readFileSync(process.argv[2])
if(crypto.createHash('sha256').update(bytes).digest('hex')!==JSON.parse(fs.readFileSync('evidence/protocol.json')).sha256)throw Error('hash')
const rows=[]
for(const a of JSON.parse(bytes).data)for(const p of a.paragraphs){
 const tasks=p.qas.filter(x=>labels.has(x.id))
 if(!tasks.length)continue
 const db=new DatabaseSync(':memory:'),header={cwd:'/study',id:'s',createdAt:1}
 const query={listSessions:async()=>[{header}],readSession:async()=>({session:header,events:[{type:'user/message',seq:0,data:{role:'user',source:{kind:'user'},content:[{type:'text',text:p.context}]}}]})}
 const api=archive(db,query,{header:{...header,id:'current'}})
 await api('apply',(await api('preview')).token)
 for(const q of tasks){
  const h=(await api('find',q.question)).hits[0]
  if(h)rows.push([features(q.question,h.excerpt),+labels.get(q.id)])
 }
 db.close()
}
const w=rows[0][0].map(()=>0)
for(let epoch=0;epoch<100;epoch++){
 const rate=.025/(1+epoch/15)
 for(const [x,y] of rows){
  const delta=y-1/(1+Math.exp(-w.reduce((a,v,i)=>a+x[i]*v,0)))
  for(let j=0;j<w.length;j++)w[j]+=rate*(delta*x[j]-.0005*w[j])
 }
}
console.log(JSON.stringify(w.map(x=>+x.toFixed(7))))
