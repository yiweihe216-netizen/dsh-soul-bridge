import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {beliefBook} from '../beliefs.mjs'
import {think} from '../think.mjs'
import {replay} from '../contract.mjs'
const old=n=>import(pathToFileURL(path.resolve(process.argv[2],n+'.mjs')))
const legacy=await old('beliefs'),writer=await old('think')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'scope-upgrade-'))
try{
 for(const k of Object.keys(process.env))if(k.startsWith('DSH_'))delete process.env[k]
 const owner='123456',file=path.join(root,'材料','reading.md')
 fs.mkdirSync(path.dirname(file))
 const statements=['南楼〔s1〕在2027-09-01开放','公告称，南楼〔s1〕在2027-09-01开门']
 fs.writeFileSync(file,'# 南楼营业？\n'+statements.map((s,i)=>'支持 | r'+i+' | '+s).join('\n'))
 const review={verdict:'pass',reason:'核验材料内容',challenge:'是否需要补充来源'}
 const draft={claim:'旧观点只作对照',paragraph:'有关当日开放',limit:'只有两个来源',test:'复查当日公告',citations:statements.map((quote,i)=>({ref:'r'+i,quote}))}
 await writer.think(root,'old',async i=>i?review:draft,'reading.md')
 const dir=path.join(root,'观点候选'),name=fs.readdirSync(dir)[0]
 const original=legacy.beliefBook(root,owner)
 original.accept(name,original.inspect(name).token,'旧版确认原文')
 assert.match(original.report('reading'),/旧观点/)
 const book=beliefBook(root,owner)
 assert.doesNotMatch(book.report('reading'),/旧观点/)
 assert.match(book.report('reading',true),/旧观点/)
 assert.throws(()=>book.inspect(name))
 Object.assign(process.env,{DSH_THINK_REVISIT:'1',DSH_VIEW_OWNER:owner})
 const calls=[]
 await think(root,'new',async(i,input)=>{calls.push(input);return i?review:{...draft,claim:'新观点限指定日期'}},'reading.md')
 assert.equal(calls.length,2)
 assert.doesNotMatch(JSON.stringify(calls),/旧观点/)
 const next=fs.readdirSync(dir).find(x=>x!==name)
 const token=book.inspect(next).token
 assert.throws(()=>book.accept(next,token,'没有确认范围'))
 book.accept(next,token,'已核实范围和时间','已核范围')
 assert.match((await replay(root))[0].body,/新观点/)
 assert.doesNotMatch((await replay(root,{preset:'other'}))[0].body,/新观点|旧观点/)
 book.withdraw('reading',2,'撤回新判断记录')
 assert.match((await replay(root))[0].body,/已撤回/)
 assert.throws(()=>book.restore('reading',1,3,'尝试恢复旧观点'))
 console.log('PASS QQ36 old scoped record history-only, review token expired, prior hidden in both passes, reapproval, isolated role, withdrawal, rejected stale restore')
}finally{fs.rmSync(root,{recursive:true,force:true})}
