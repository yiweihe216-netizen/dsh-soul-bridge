import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {shopping} from '../src/shop.js'
const db=new DatabaseSync(':memory:')
const sim=shopping(db,'offline',()=>Date.UTC(2026,1,1,5))
const run=(op,arg)=>sim({header:{cwd:'demo'}},op,arg)
try{
  console.log('全程离线，商品、价格和商户均为虚构，无真实订单或扣款。')
  run('on')
  for(const x of run('catalog').items)console.log(x.platform,x.sku,'模拟总价',x.total/100,'元')
  run('permit','mt_meal')
  const id=run('quote','mt_meal').order.id
  const paid=run('settle',id)
  console.log('一次预授权后，模拟结算',paid.status,'剩余模拟预算',paid.remaining/100,'元')
  for(let i=0;i<20;i++)run('settle',id)
  assert.equal(run('history').records.length,1)
  console.log('重复提交 20 次后，已记账笔数',run('history').records.length)
  const cart=run('quote','tb_book').order
  run('approve',cart.id)
  run('change',cart.id)
  console.log('报价改变后重新结算',run('settle',cart.id).status)
  const order=run('quote','jd_paper').order
  run('approve',order.id)
  console.log('京东样例模拟结算后剩余',run('settle',order.id).remaining/100,'元')
  console.log('再次申请购物',run('approve',run('quote','tb_book').order.id).status)
  console.log('实际扣款',run('status').actualCharge,'元。演示结束。')
}finally{db.close()}
