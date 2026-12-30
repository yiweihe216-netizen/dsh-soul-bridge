import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const spec=JSON.parse(fs.readFileSync(new URL('./continuity.json',import.meta.url)))
const base=path.resolve(process.argv[2]),version=JSON.parse(fs.readFileSync(path.join(base,'package/package.json'))).version
const load=n=>import(pathToFileURL(path.join(base,n+'.mjs')))
const {beliefBook}=await load('beliefs'),{think}=await load('think')
for(const k of Object.keys(process.env))if(k.startsWith('DSH_'))delete process.env[k]
for(const seed of spec.seeds){
 let state=seed
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'continuity-')),owner='123456'
 const book=()=>beliefBook(root,owner),folder=path.join(root,'材料'),out=path.join(root,'观点候选')
 fs.mkdirSync(folder)
 const events=[]
 try{
  for(let block=0;block<spec.blocks;block++){
   const day=1+block*spec.blockDays,rev=1+3*block
   state=(Math.imul(state,1664525)+1013904223)>>>0
   const opposite=state<2147483648,claim='第'+day+'日观察结果。'
   const citations=[{ref:'a',quote:'甲组练习后分数提高'},{ref:'b',quote:'乙组练习后分数'+(opposite?'下降':'提高')}]
   const raw=['# 第'+day+'日阅读观察？',...citations.map((c,i)=>(i&&opposite?'反例':'支持')+' | '+c.ref+' | '+c.quote)].join('\n')
   fs.writeFileSync(path.join(folder,'study.md'),raw)
   const before=fs.existsSync(out)?fs.readdirSync(out):[]
   await think(root,'synthetic',async i=>i?{verdict:'pass',reason:'仅保留假设',challenge:'如何增加对照'}:{claim,paragraph:'仅供合成对照',limit:'样本规模有限',test:'扩大对照样本',citations},'study.md')
   const name=fs.readdirSync(out).find(n=>!before.includes(n)),b=book()
   b.accept(name,b.inspect(name).token,'复核合成记录')
   const check=(phase,revision,live,extra=true)=>{
    const x=book(),visible=x.report('study').includes(claim),count=x.read('study').length
    events.push({day:day+spec.checks.indexOf(phase),opposite,phase,revision,count,visible,extra,pass:extra&&count===revision&&visible===live})
   }
   check('approved',rev,true)
   function inject(op,action){
    const fn=fs[op];let hit=false
    fs[op]=function(file,...args){
     if(typeof file==='string'&&file.startsWith(root+path.sep+'.qq-')){
      hit=true;throw Object.assign(Error('synthetic I/O failure'),{code:'EIO'})
     }
     return fn.call(this,file,...args)
    }
    try{action();return false}catch(e){return hit&&e.code==='EIO'}finally{fs[op]=fn}
   }
   check('readFailure',rev,true,inject('readFileSync',()=>b.report('study')))
   check('writeFailureBeforeCreate',rev,true,inject('writeFileSync',()=>b.withdraw('study',rev,'故障模拟撤回')))
   b.withdraw('study',rev,'完成模拟撤回')
   check('withdrawn',rev+1,false)
   b.restore('study',rev,rev+1,'核验后重新恢复')
   check('restored',rev+2,true)
   check('reopened',rev+2,true,book().read('study').every((e,i)=>e.rev===i+1))
  }
  console.log(JSON.stringify({version,seed,events}))
  assert.equal(events.length,72)
  assert.ok(events.every(x=>x.pass))
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
