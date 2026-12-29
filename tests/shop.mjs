import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {shopping} from '../src/shop.js'
import {localChat} from '../worker/cycle.mjs'
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  let time=Date.UTC(2026,0,1,1)
  const wallet=shopping(db,'demo',()=>time)
  const run=(op,arg,cwd='project')=>wallet({header:{cwd}},op,arg)
  run('on')
  return {run,db,advance:ms=>time+=ms}
}
test('三套模拟目录，按分计算含运费和包装费的总额',t=>{
  const {run}=setup(t)
  assert.deepEqual(run('catalog').items.map(x=>x.total),[1500,2000,3000])
  assert.throws(()=>run('quote','other'))
})
test('未经批准不得结算，重复提交不会重复记账',t=>{
  const {run}=setup(t)
  const id=run('quote','mt_meal').order.id
  assert.throws(()=>run('settle',id))
  run('approve',id)
  assert.equal(run('settle',id).used,2000)
  for(let i=0;i<20;i++)assert.equal(run('settle',id).used,2000)
  assert.equal(run('history').records.length,1)
  assert.equal(run('history').actualCharge,0)
})
test('预授权只允许指定的一件商品且只使用一次',t=>{
  const {run}=setup(t)
  run('permit','tb_book')
  assert.throws(()=>run('quote','jd_paper'))
  const id=run('quote','tb_book').order.id
  assert.equal(run('settle',id).status,'simulated')
  assert(!run('quote','tb_book').order.approved)
})
test('超时、关停、涨价、预算不足均无额外扣减',t=>{
  const {run,advance}=setup(t)
  for(const op of ['expire','off','change','ok']){
    run('permit','jd_paper')
    const id=run('quote','jd_paper').order.id
    if(op==='expire')advance(300001)
    if(op==='off'){run('off');run('on')}
    if(op==='change')run('change',id)
    assert.equal(run('settle',id).used,op==='ok'?3000:0)
  }
  assert.throws(()=>run('permit','jd_paper'))
  const id=run('quote','jd_paper').order.id
  assert.equal(run('approve',id).status,'over_budget')
  advance(86400000)
  assert.equal(run('status').used,0)
})
test('其他项目无权结算，重新核对商家和运费',t=>{
  const {run,db}=setup(t)
  run('permit','mt_meal')
  const id=run('quote','mt_meal').order.id
  run('on',undefined,'other')
  assert.throws(()=>run('settle',id,'other'))
  db.exec("UPDATE shop_demo SET state=json_set(state,'$.order.delivery',999) WHERE json_extract(state,'$.order.id') IS NOT NULL")
  assert.equal(run('settle',id).status,'quote_changed')
  assert.equal(run('status').used,0)
})
test('本地两种协议离线回放，相同消息、关闭重定向、拒绝自定义外部地址',async()=>{
  for(const mode of ['ollama','compatible']){
    const result=await localChat(mode,'demo',[],async(url,options)=>{
      assert(url.startsWith('http://127.0.0.1:'))
      assert.equal(options.redirect,'error')
      const message={content:'{"pick":0}'}
      return {ok:true,json:async()=>mode==='ollama'?{message}:{choices:[{message}]}}
    })
    assert.equal(result.pick,0)
  }
  await assert.rejects(localChat('external','x',[]))
})
