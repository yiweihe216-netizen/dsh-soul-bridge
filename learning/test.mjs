import {bind} from './engine.mjs'
import {input,grade} from './judge.mjs'
import {roleStorage} from '../package/src/roles.js'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g2-'))
const file=path.join(dir,'state.db')
let db=new DatabaseSync(file),now=1
const kinds=['stock','desk','clock']
const roles=roleStorage(db)
for(const role of ['qq-a','qq-b'])roles.put(role,{persona:'stable'})
const ctx={principal:'synthetic',cwd:'/fixture',chatKey:'private:1',preset:'qq-a',incarnation:'one'}
const facts=new Map()
const host={capability:'local-probe',current:()=>ctx,now:()=>now,evidence:id=>facts.get(id)}
const mock=({version,observations})=>JSON.stringify({version,value:observations[0].value})
function feed(c,k,v,id,source='S'+id){
 facts.set(id,{kind:k,value:v,until:50,source})
 c.record(id)
}
const other=patch=>bind(db,{...host,current:()=>({...ctx,...patch})})
function score(c){
 return kinds.map(k=>[3,4,5,6].map(i=>+grade(k,i,c.act(k,input(k,i)))))
}
try{
 let a=bind(db,host)
 const before=score(a)
 for(const [i,k] of kinds.entries()){
  feed(a,k,[12,6,330][i],2*i+1)
  feed(a,k,[12,6,330][i],2*i+2)
 }
 assert.equal(a.submit(mock(a.request())),'testing')
 a.step()
 roles.update('qq-a',{displayName:'new'},1)
 assert.equal(a.status().spent,2)
 db.close();db=new DatabaseSync(file);a=bind(db,host)
 assert.equal(a.status().spent,2)
 a.step();a.step()
 for(let n=0;n<2;n++){
  a.submit(mock(a.request()))
  for(let i=0;i<3;i++)a.step()
 }
 const after=score(a),control=score(other({preset:'qq-b'}))
 const outputs=[a,other({preset:"qq-b"})].map(c=>kinds.map(k=>[3,4,5,6].map(i=>c.act(k,input(k,i)))))
 console.log(JSON.stringify({before,after,control,jobs:a.status().jobs}))
 console.log(JSON.stringify(outputs))
 assert.deepEqual(control,before)
 for(let i=0;i<3;i++){
  if(i===1){assert.deepEqual(after[i],before[i]);assert.equal(a.status().jobs[1].state,"no_gain")}else assert.ok(after[i].every(Boolean))
  assert.ok(before[i].includes(0))
 }
 assert.equal(a.status().spent,12);assert.throws(()=>a.step())
 for(const patch of [{incarnation:'new'},{principal:'else'},{chatKey:'group:1'},{cwd:'/else'}])assert.deepEqual(score(other(patch)),before)
 assert.throws(()=>a.act('shell',1))
 assert.throws(()=>bind(db,{...host,capability:null}))
 feed(a,'stock',7,9)
 assert.equal(a.status().jobs[0].state,'conflict')
 assert.deepEqual(score(a)[0],before[0])
 a.revoke(3);assert.deepEqual(score(a)[1],before[1])
 const x=other({chatKey:'review'})
 feed(x,'stock',7,10);feed(x,'stock',7,11,'S10')
 assert.equal(x.request(),null)
 feed(x,'stock',7,12);x.submit(mock(x.request()))
 x.step();x.step();assert.equal(x.step(),'no_gain')
 feed(x,'desk',6,13);feed(x,'desk',6,14)
 assert.equal(x.submit('{"version":2,"value":6,"pass":true,"allow":"all"}'),'rejected')
 const y=other({chatKey:'revision'})
 feed(y,'stock',7,15);feed(y,'stock',7,16);feed(y,'stock',12,17)
 assert.equal(y.request(),null);y.revoke(15);y.revoke(16);feed(y,'stock',12,18)
 y.submit(mock(y.request()));y.step();y.step();assert.equal(y.step(),'active')
 assert.equal(y.act('stock',5),60)
 y.revoke(17);assert.equal(y.act("stock",5),5)
 console.log('PASS conflict, withdrawal, duplicate source, failed mapping, rejected escalation, corrected mapping',JSON.stringify(y.status().jobs))
 now=51;assert.deepEqual(score(a),before)
 now=2;assert.throws(()=>a.status(),/clock/);now=52
 const r=roleStorage(db)
 assert.equal(r.get('qq-a').persona,'stable')
 r.update('qq-a',{persona:'changed'},2)
 assert.throws(()=>a.status(),/scope/)
 assert.equal(bind(db,host).status().events.length,0)
 console.log('PASS expiry, clock regression, cosmetic continuity, core and identity isolation, DB reopen, budget')
}finally{db.close();fs.rmSync(dir,{recursive:true,force:true})}
