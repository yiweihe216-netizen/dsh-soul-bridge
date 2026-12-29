import {randomBytes} from 'node:crypto'
const fail=message=>{throw new Error(message)}
const month=ms=>new Date(ms+28800000).toISOString().slice(0,7)
const yuan=n=>(n/100).toFixed(2)
function amount(s){
 if(!/^(0|[1-9]\d{0,5})(\.\d{1,2})?$/.test(s))fail('金额请用元，最多两位小数')
 const [a,b='']=s.split('.')
 return Number(a)*100+Number(b.padEnd(2,'0'))
}
export function compare(input){
 if(typeof input!=='string'||input.length>200)fail('请提供报价')
 const rows=input.trim().split(/\s+/)
 if(rows.length>3)fail('最多三个平台')
 const seen=new Set()
 return rows.map(line=>{
  const [platform,...parts]=line.split('/')
  if(!['tb','mt','jd'].includes(platform)||seen.has(platform)||parts.length!==4)fail('每个平台仅一项，按 平台/商品合计/配送/包装/优惠 填写')
  seen.add(platform)
  const [goods,delivery,pack,discount]=parts.map(amount)
  const total=goods+delivery+pack-discount
  if(!goods||total<=0||total>99999999)fail('核对商品及优惠金额')
  return {platform,total:yuan(total)}
 }).sort((a,b)=>Number(a.total)-Number(b.total))
}
export function ledger(db,clock=Date.now){
 db.exec(`CREATE TABLE IF NOT EXISTS spend_limit(month TEXT PRIMARY KEY,cap INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS spend_entry(id TEXT PRIMARY KEY,tag TEXT UNIQUE,platform TEXT,estimate INTEGER,actual INTEGER,state TEXT,period TEXT,created INTEGER);
 CREATE INDEX IF NOT EXISTS spend_period ON spend_entry(state,period)`)
 return (session,line='')=>{
  const h=session?.header
  if(!h?.cwd||h.origin==='subagent'||h.parentSession)fail('仅限主会话')
  if(typeof line!=='string'||line.length>240)fail('参数过长')
  const [op='status',...args]=line.trim().split(/\s+/).filter(Boolean)
  if(op==='compare')return {报价:compare(args.join(' ')),说明:'手填含费总价，不核验商品等价性，不占预算'}
  const [a,b,c]=args
  db.exec('SAVEPOINT spend_op')
  try{
   const now=clock(),m=month(now)
   const get=(sql,...p)=>db.prepare(sql).get(...p)
   const run=(sql,...p)=>db.prepare(sql).run(...p)
   // Serialize writers before reading available funds, including across processes.
   run('INSERT OR IGNORE INTO spend_limit VALUES(?,0)',m)
   const cap=()=>get('SELECT cap FROM spend_limit WHERE month=?',m).cap
   const held=()=>get("SELECT coalesce(sum(estimate),0) n FROM spend_entry WHERE state='held'").n
   const paid=()=>get("SELECT coalesce(sum(actual),0) n FROM spend_entry WHERE state='paid' AND period=?",m).n
   const left=()=>cap()-held()-paid()
   const lookup=id=>get('SELECT * FROM spend_entry WHERE id=?',id)
   const view=r=>({编号:r.id,用途:r.tag,平台:r.platform,预留:yuan(r.estimate),实付:r.actual===null?null:yuan(r.actual),状态:r.state,月份:r.period})
   let detail={}
   if(op==='limit'&&args.length===1){
    run('UPDATE spend_limit SET cap=? WHERE month=?',amount(a),m)
   }else if(op==='hold'&&args.length===3){
    if(!/^[a-z][a-z0-9_-]{0,19}$/.test(a)||/\d{5}/.test(a)||!['tb','mt','jd'].includes(b))fail('使用简短英文用途代号和 tb/mt/jd')
    const n=amount(c)
    if(!n)fail('金额必须大于零')
    const old=get('SELECT * FROM spend_entry WHERE tag=?',a)
    if(old){
     if(old.platform!==b||old.estimate!==n)fail('用途代号已用，先查原记录')
     detail={已有记录:view(old)}
    }else{
     if(n>left())fail('本月本地余额不足，请检查限额或待核对记录')
     const id=randomBytes(6).toString('hex')
     run("INSERT INTO spend_entry VALUES(?,?,?,?,NULL,'held',?,?)",id,a,b,n,m,now)
     detail={记录:view(lookup(id))}
    }
   }else if((op==='paid'&&args.length===2)||(op==='cancel'&&args.length===1)){
    const row=lookup(a)
    if(!row)fail('记录不存在')
    const state=op==='paid'?'paid':'cancelled',actual=op==='paid'?amount(b):null
    if(row.state==='held'){
     run('UPDATE spend_entry SET state=?,actual=?,period=? WHERE id=?',state,actual,m,a)
    }else if(row.state!==state||row.actual!==actual)fail('已结束，不可重复修改')
    detail={记录:view(lookup(a))}
   }else if(op==='list'&&args.length<=1&&/^[0-9]{1,5}$/.test(a??'0')){
    detail={记录:db.prepare("SELECT * FROM spend_entry ORDER BY (state='held') DESC,created DESC,rowid DESC LIMIT 10 OFFSET ?").all(Number(a??0)*10).map(view)}
   }else if(op!=='status'||args.length)fail('支持 status / limit / compare / hold / paid / cancel / list')
   const result={说明:'本地手工账，未查询或操作平台、钱包',月份:m,限额:yuan(cap()),待核对:yuan(held()),已记支出:yuan(paid()),可用:yuan(left()),...detail}
   db.exec('RELEASE spend_op')
   return result
  }catch(e){db.exec('ROLLBACK TO spend_op; RELEASE spend_op');throw e}
 }
}
export function registerSpend(ctx,db,track,output,disposers){
 const handle=ledger(db)
 disposers.push(ctx.commands.register({name:'spend',description:'本地消费预算与比价，不下单不扣款',recordInput:false,input:{hint:'status | compare tb/20/3/0/2 jd/22/0/0/0 | limit 元 | hold 代号 平台 元 | paid 编号 元 | cancel 编号 | list'},
 handler:track(async({agent,rawInput})=>{
  try{return {kind:'success',text:JSON.stringify(handle(agent.session,rawInput??''))}}
  catch(e){return {kind:'error',text:e.code?'本地账本忙或异常，请先查记录':e.message}}
 })}))
 disposers.push(ctx.tools.register({name:'spend_compare',host:'independent',output,description:'仅计算用户给出的同规格人民币报价，按含费总价排序。无联网、无账本权限。格式如 tb/20/3/0/2 jd/22/0/0/0，依次为平台 tb/mt/jd、商品合计、配送、包装、优惠。',parameters:{type:'object',properties:{offers:{type:'string',maxLength:200}},required:['offers'],additionalProperties:false},
 async execute(input){
  if(Object.keys(input).some(k=>k!=='offers'))fail('只接受报价')
  return {text:JSON.stringify(compare(input.offers))}
 }}))
}
