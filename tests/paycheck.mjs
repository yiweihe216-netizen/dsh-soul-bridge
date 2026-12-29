import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectPayment,checkoutGuide} from '../src/paycheck.js'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
function setup(t){
  const home=fs.mkdtempSync(join(tmpdir(),'check-pay-'))
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
  const dsh=join(home,'.dsh'),path=join(home,'.local','bin')
  return {home,dsh,path,windows:false}
}
test('无组件时不报告就绪',t=>{
  const a=inspectPayment(setup(t))
  assert.equal(a.componentsDetected,false)
  assert.equal(a.wallet,'未查询')
})
test('只检查文件，不执行 CLI，不返回个人路径或凭证',t=>{
  const x=setup(t)
  fs.mkdirSync(x.path,{recursive:true})
  fs.writeFileSync(join(x.path,'alipay-bot'),'example')
  for(const name of ['alipay-authenticate-wallet','alipay-payment-skill']){
    const dir=join(x.dsh,'skills',name)
    fs.mkdirSync(dir,{recursive:true})
    fs.writeFileSync(join(dir,'SKILL.md'),'---\r\nname: '+name+'\r\nmetadata:\r\n  version: "1.0.18"\r\n---\r\nexample')
  }
  const r=inspectPayment(x)
  assert(r.componentsDetected&&r.onPath)
  assert.equal(r.skills[0].version,'1.0.18')
  assert(!JSON.stringify(r).includes(x.home))
  assert.equal(r.payment,'未发起')
})
test('只输出固定官方站点，拒绝自定义地址',()=>{
  for(const k of ['mt','jd','tb'])assert.equal(checkoutGuide(k).submitted,false)
  for(const k of ['https://example.org','__proto__','toString','tb https://example.org'])assert.throws(()=>checkoutGuide(k))
})
