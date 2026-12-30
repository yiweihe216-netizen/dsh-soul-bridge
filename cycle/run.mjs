import {DatabaseSync} from 'node:sqlite'
import {roleStorage} from '../package/src/roles.js'
import {connect} from './engine.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
if(process.argv[2]&&(!process.send&&process.env.G1_CHILD!=='fixture'||!/^cycle-[a-zA-Z0-9]+$/.test(path.basename(process.argv[2]))||path.dirname(process.argv[2])!==os.tmpdir()))throw Error('no path arguments')
const root=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),'cycle-'))
const db=new DatabaseSync(path.join(root,'trial.db')),roles=roleStorage(db)
const current=()=>({agentPreset:'qq-a',principal:'fixture',cwd:'/fixture',chatKey:'private:1'})
// Oracle compares original epoch numbers before any timestamp formatting.
function fixture(i){
 const first=Date.UTC(2025,0,i,13),later=first+3600000
 const stamp=(v,h)=>new Date(v+h*3600000).toISOString().slice(0,19)+(h>=0?'+':'-')+String(Math.abs(h)).padStart(2,'0')+':00'
 const offsets=i<=2?[8,0]:i<=6?(i%2?[5,-2]:[0,0]):i<=12?(i%3?[9,-5]:[-4,2]):[0,0]
 const data=[first,later].map((n,k)=>[n,stamp(n,offsets[k])])
 if(i%2)data.reverse()
 return {at:i,session:'s'+i,pair:data.map(x=>x[1]),answer:Number(data[0][0]>data[1][0])}
}
let outage=false
const auth={current,allow:'offline-deadline-trial',read:i=>outage?null:fixture(i),grade:i=>fixture(i).answer}
if(process.argv[2]){
 const a=connect(db,auth)
 assert.equal(a.state().jobs[0].probes.length,1)
 for(const i of [4,5,6]){a.observe(i);a.step()}
 assert.equal(a.state().method,'instant')
 db.close()
}else try{
 for(const r of ['qq-a','qq-b'])roles.put(r,{persona:'stable'})
 const core=roles.get('qq-a')
 assert.throws(()=>connect(db,{}))
 const a=connect(db,auth),other=patch=>connect(db,{...auth,current:()=>({...current(),...patch})})
 const b=other({agentPreset:'qq-b'})
 const score=c=>[7,8,9,10,11,12].map(i=>Number(c.act(fixture(i).pair)===fixture(i).answer))
 const before=score(a)
 a.observe(1);assert.throws(()=>a.observe(1));a.observe(2);assert.equal(a.step(),'planned')
 a.observe(3);outage=true;assert.equal(a.step(),'retry');outage=false;a.step()
 const child=spawnSync(process.execPath,[import.meta.filename,root],{encoding:'utf8',env:{...process.env,G1_CHILD:'fixture'}})
 assert.equal(child.status,0,child.stderr)
 const after=score(a)
 assert.equal(after.reduce((a,b)=>a+b),6);assert.deepEqual(score(b),before)
 assert.equal(before.reduce((a,b)=>a+b),2)
 for(const p of [{cwd:'/else'},{chatKey:'group:1'},{principal:'other'}])assert.deepEqual(score(other(p)),before)
 assert.deepEqual(core,roles.get('qq-a'))
 console.log(JSON.stringify({before,after,untreated:score(b),job:a.state().jobs[0]}))
 outage=true;assert.deepEqual(score(a),before);outage=false
 auth.allow='disabled';assert.throws(()=>a.act(fixture(7).pair));auth.allow='offline-deadline-trial'
 a.revoke(3);assert.deepEqual(score(a),before)
 for(const mode of ['tie','outage','rollback']){
  const c=other({chatKey:mode})
  c.observe(1);c.observe(2);c.step()
  if(mode==='outage'){
   c.observe(3);outage=true;for(let i=0;i<6;i++)c.step();outage=false
   assert.equal(c.state().jobs[0].status,'exhausted')
  }else{
   for(let i of mode==='tie'?[13,14,15,16]:[3,4,5,6]){c.observe(i);c.step()}
   if(mode==='rollback'){assert.equal(c.state().method,'instant');c.rollback()}
   else assert.equal(c.state().jobs[0].status,'insufficient gain')
  }
  assert.deepEqual(score(c),before)
  console.log(mode,c.state().jobs[0].status)
 }
 console.log('PASS cross-process resume, withdrawal, identity boundaries, stable role')
}finally{db.close();fs.rmSync(root,{recursive:true,force:true})}
