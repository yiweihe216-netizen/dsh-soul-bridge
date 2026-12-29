import {apply} from '../index.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'

test('完整插件注册、跨进程生成与按需召回（模拟宿主）',async t=>{
  const cwd=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'bridge6-')))
  const database=join(cwd,'evolve.sqlite')
  const agent={session:{id:'demo',header:{cwd}}}
  const defs={},events={}
  const register=d=>{defs[d.name]=d;return ()=>{}}
  const ctx={get:()=>undefined,on:(k,f)=>{events[k]=f;return ()=>{}},commands:{register},tools:{register},systemPrompt:{section:register,register},provide:()=>()=>{}}
  t.after(async()=>{await events.dispose?.();fs.rmSync(cwd,{recursive:true,force:true})})
  apply(ctx,{database,profile:'tui',enabled:false,memory:{enabled:true}})
  async function command(name,rawInput){
    const r=await defs[name].handler({agent,rawInput})
    assert.equal(r.kind,'success',r.text)
    return JSON.parse(r.text)
  }
  assert.equal((await command("spend","status")).可用,"0.00")
  assert.equal(JSON.parse((await defs.spend_compare.execute({offers:"mt/20/2/1/3"})).text)[0].total,"20.00")
  await assert.rejects(defs.spend_compare.execute({offers:"jd/1/0/0/0",action:"paid"}))
  assert.equal((await command('paycheck','mt')).submitted,false)
  assert.equal((await command('paycheck','status')).payment,'未发起')
  await command('shop','on')
  await command('shop','permit mt_meal')
  const quote=JSON.parse((await defs.shop_demo.execute({action:'quote',arg:'mt_meal'},{agent})).text)
  assert.equal(quote.order.total,2000)
  await assert.rejects(defs.shop_demo.execute({action:'approve',arg:quote.order.id},{agent}))
  const receipt=JSON.parse((await defs.shop_demo.execute({action:'settle',arg:quote.order.id},{agent})).text)
  assert.equal(receipt.actualCharge,0)
  assert.equal(receipt.status,'simulated')
  await command('vault','bind '+cwd)
  const {id}=await command('mind','on')
  for(const op of ['seed 经济学','sources local','life on','note 经济学中的机会成本'])await command('mind',op)
  const child=spawnSync(process.execPath,[join(import.meta.dirname,'../worker/guard.mjs'),database,id],{encoding:'utf8',env:{...process.env,SOUL_MODEL:''},timeout:7000})
  assert.equal(child.status,0,child.stderr)
  assert.match(child.stdout,/见闻/)
  const result=await defs.mind_find.execute({query:'机会成本'},{agent})
  assert.match(result.text,/机会成本/)
  const why=await defs.mind_why.execute({topic:'经济学'},{agent})
  assert.match(why.text,/经济学 3 → 4/)
  await command('mind','life off')
  await assert.rejects(defs.mind_why.execute({topic:'经济学'},{agent}))
  assert.match(defs['bridge:persona'].text({agent}),/创作-/)
})
