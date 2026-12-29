// Local-only training ledger. No network, real merchants, addresses or payment credentials.
import {randomUUID} from 'node:crypto'
import {hash} from './util.js'
const catalog={
  tb_book:{platform:'淘宝',seller:'模拟书店',sku:'笔记本 A5 蓝色 1本',goods:1250,delivery:300,packing:0,discount:50},
  mt_meal:{platform:'美团外卖',seller:'模拟餐厅',sku:'午餐 标准份 1份',goods:1780,delivery:350,packing:150,discount:280},
  jd_paper:{platform:'京东',seller:'模拟文具店',sku:'A4纸 1包',goods:2600,delivery:600,packing:0,discount:200}
}
const demo={mode:'仅本机模拟',realOrder:false,actualCharge:0,currency:'CNY',unit:'分'}
const day=now=>new Date(now+8*3600000).toISOString().slice(0,10)
function quote(code){
  if(!Object.hasOwn(catalog,code))throw Error('只允许模拟目录中的商品')
  const x=catalog[code]
  return {code,...x,total:x.goods+x.delivery+x.packing-x.discount}
}
export function shopping(db,profile,clock=Date.now){
  db.exec(`CREATE TABLE IF NOT EXISTS shop_demo(scope TEXT PRIMARY KEY,state TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS shop_demo_log(scope TEXT,id TEXT,status TEXT,code TEXT,total INTEGER,at INTEGER,PRIMARY KEY(scope,id))`)
  return function handle(s,op='status',arg=''){
    const h=s?.header
    if(!h?.cwd||h.origin==='subagent'||h.parentSession)throw Error('仅主会话')
    const scope=hash(JSON.stringify([profile,h.cwd]))
    const now=clock()
    if(op==='catalog')return {...demo,items:Object.keys(catalog).map(quote)}
    db.exec('SAVEPOINT shop_demo_tx')
    try{
      db.prepare('INSERT OR IGNORE INTO shop_demo VALUES(?,?)').run(scope,JSON.stringify({enabled:false,limit:5000,used:0,day:day(now)}))
      const v=JSON.parse(db.prepare('SELECT state FROM shop_demo WHERE scope=?').get(scope).state)
      if(day(now)>v.day){v.day=day(now);v.used=0}
      const prior=id=>db.prepare('SELECT id,code,status,total FROM shop_demo_log WHERE scope=? AND id=?').get(scope,id)
      const close=status=>{
        const {id,code,total}=v.order
        db.prepare('INSERT INTO shop_demo_log VALUES(?,?,?,?,?,?)').run(scope,id,status,code,total,now)
        delete v.order
        return prior(id)
      }
      if(v.permit&&now>=v.permit.until)delete v.permit
      if(v.order&&now>=v.order.expires)close('expired')
      let result={}
      if(op==='on'||op==='off'){
        if(arg)throw Error('无需额外参数')
        v.enabled=op==='on'
        if(!v.enabled)delete v.permit
        if(!v.enabled&&v.order)result=close('cancelled')
      }else if(op==='history'){
        result={records:db.prepare('SELECT id,code,total,status,at FROM shop_demo_log WHERE scope=? ORDER BY at DESC,rowid DESC LIMIT 20').all(scope)}
      }else if(op==='status'){
        result={order:v.order??null,permit:v.permit??null}
      }else if(!v.enabled)throw Error('模拟购物未开启')
      else if(op==='permit'){
        if(v.order||v.permit)throw Error('已有订单或授权，先取消或关闭模拟')
        const q=quote(arg)
        if(v.used+q.total>v.limit)throw Error('剩余模拟预算不足')
        v.permit={item:q,until:now+300000}
        result={permit:v.permit}
      }else if(op==='quote'){
        const q=quote(arg)
        if(v.order&&v.order.code!==arg)throw Error('先取消上一笔模拟订单')
        if(!v.order){
          const ok=v.permit&&JSON.stringify(v.permit.item)===JSON.stringify(q)
          if(v.permit&&!ok)throw Error('不在本次预授权内')
          v.order={...q,id:randomUUID(),expires:v.permit?.until??now+300000,approved:!!ok}
          delete v.permit
        }
        result={order:v.order}
      }else if(['approve','cancel','settle','change'].includes(op)){
        if(!/^[a-f0-9-]{36}$/.test(arg))throw Error('需要模拟订单编号')
        const previous=prior(arg)
        if(previous)result={...previous,replay:true}
        else{
          const o=v.order
          if(!o||o.id!==arg)throw Error('未找到对应订单')
          if(op==='cancel')result=close('cancelled')
          else if(op==='change'){
            o.delivery+=100;o.total+=100
            result=close('price_changed')
          }else if(op==='approve'){
            if(v.used+o.total>v.limit)result=close('over_budget')
            else{o.approved=true;result={order:o}}
          }else if(!o.approved)throw Error('请先在本地逐笔确认模拟报价')
          else if(JSON.stringify(o)!==JSON.stringify({...quote(o.code),id:o.id,expires:o.expires,approved:true}))result=close('quote_changed')
          else if(v.used+o.total>v.limit)result=close('over_budget')
          else{v.used+=o.total;result=close('simulated')}
        }
      }else throw Error('仅支持 status catalog on off permit quote approve settle cancel change history')
      db.prepare('UPDATE shop_demo SET state=? WHERE scope=?').run(JSON.stringify(v),scope)
      db.exec('RELEASE shop_demo_tx')
      return {...demo,enabled:v.enabled,limit:v.limit,used:v.used,remaining:v.limit-v.used,...result}
    }catch(e){db.exec('ROLLBACK TO shop_demo_tx; RELEASE shop_demo_tx');throw e}
  }
}
export function registerShop(ctx,db,profile,track,output,disposers){
  const handle=shopping(db,profile)
  disposers.push(ctx.commands.register({
    name:'shop',description:'离线购物模拟，无真实支付',recordInput:false,
    input:{hint:'catalog | on | permit mt_meal | quote mt_meal | approve 编号 | settle 编号 | cancel 编号 | history | off'},
    handler:track(async({agent,rawInput})=>{
      const [op,arg,...extra]=String(rawInput??'').trim().split(/\s+/).filter(Boolean)
      try{
        if(extra.length)throw Error('仅支持模拟目录或单个模拟编号')
        return {kind:'success',text:JSON.stringify(handle(agent.session,op,arg))}
      }catch(e){return {kind:'error',text:e.message}}
    })
  }))
  disposers.push(ctx.tools.register({
    name:'shop_demo',description:'纯模拟，无真实订单、无扣款。只能查目录、查看状态、申请模拟报价和执行已确认的模拟结算。禁止索要卡片或身份信息。',host:'independent',output,
    parameters:{type:'object',properties:{action:{type:'string',enum:['catalog','status','quote','settle']},arg:{type:'string',maxLength:36}},required:['action'],additionalProperties:false},
    async execute(input,exec){
      if(Object.keys(input).some(k=>!['action','arg'].includes(k))||!['catalog','status','quote','settle'].includes(input.action)||typeof (input.arg??'')!=='string'||(['catalog','status'].includes(input.action)&&input.arg!==undefined))throw Error('模拟操作无效')
      return {text:JSON.stringify(handle(exec.agent.session,input.action,input.arg))}
    }
  }))
}
