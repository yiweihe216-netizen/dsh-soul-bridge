import {generateKeyPairSync,sign,createHash} from 'node:crypto'
import fs from 'node:fs'
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const gold=JSON.parse(fs.readFileSync(new URL('gold.json',import.meta.url)))
const cases=JSON.parse(fs.readFileSync(new URL('cases.json',import.meta.url)))
process.send(publicKey.export({type:'spki',format:'pem'}))
process.on('message',m=>{
 if(Array.isArray(m))return process.send(m.map(({k,out})=>JSON.stringify(gold[k])===JSON.stringify(out)))
 const {k,out,digest,ref,issued,until}=m
 const event=createHash('sha256').update(JSON.stringify(['lab',m.alias?'alias':k])).digest('hex')
 const rows=cases[k]
 if(!['one','two'].includes(k)||rows[0][3]!==rows[1][3]||out[rows[0][0]]!==(rows[0][2]==='yes'?'supported':'refuted')||JSON.stringify(out)===JSON.stringify(gold[k]))return process.send(false)
 const version=1,reason='duplicate-origin'
 const corrected=createHash('sha256').update(JSON.stringify(gold[k])).digest('hex')
 const signature=sign(null,Buffer.from(JSON.stringify([event,ref,version,digest,reason,issued,until,corrected])),privateKey).toString('base64')
 process.send({event,ref,version,digest,reason,issued,until,corrected,signature})
})
