import fs from 'node:fs'
import {join,delimiter} from 'node:path'
import {homedir} from 'node:os'

const names=['alipay-authenticate-wallet','alipay-payment-skill']
function localFile(file,max=200000000){
  try{
    const s=fs.lstatSync(file)
    return s.isFile()&&s.size>0&&s.size<=max&&!s.isSymbolicLink()
  }catch{return false}
}
export function inspectPayment({home=homedir(),dsh=process.env.DSH_HOME||join(home,'.dsh'),path=process.env.PATH||'',windows=process.platform==='win32'}={}){
  const skills=names.map(name=>{
    const file=join(dsh,'skills',name,'SKILL.md')
    if(!localFile(file,200000))return {name,installed:false}
    try{
      const t=fs.readFileSync(file,'utf8').replace(/\r/g,'')
      const front=t.startsWith('---\n')?t.split('\n---')[0]:''
      const installed=front.match(/^name:\s*([^\s]+)$/m)?.[1]===name
      const version=front.match(/^\s*version:\s*["']?(\d+\.\d+\.\d+)/m)?.[1]
      return {name,installed,version}
    }catch{return {name,installed:false}}
  })
  const binaries=windows?['alipay-bot.exe','alipay-bot.cmd','alipay-bot.bat']:['alipay-bot']
  const has=dir=>binaries.some(f=>localFile(join(dir,f)))
  const cliFound=has(join(home,'.local','bin'))
  const onPath=path.split(delimiter).filter(Boolean).some(has)
  return {skills,cliFound,onPath,componentsDetected:skills.every(s=>s.installed)&&(onPath||cliFound),
    wallet:'未查询',merchantAccess:'未验证',payment:'未发起',scope:'仅检查本机文件，不认证文件来源，不读取账户。'}
}
const portals=Object.freeze({tb:'https://www.taobao.com/',mt:'https://www.meituan.com/',jd:'https://www.jd.com/'})
export function checkoutGuide(platform){
  if(!Object.hasOwn(portals,platform))throw Error('只支持 tb、mt、jd。请勿粘贴订单链接或卡片信息。')
  return {website:portals[platform],route:'官方平台人工结账',submitted:false,
    check:['商家及收款方','规格和数量',platform==='mt'?'餐盒费、配送费、送达时间':'运费、优惠与售后','收货地址','最终应付合计'],
    reminder:'仅当官方结账页提供相应方式时再选择支付宝，授权后以平台订单状态为准。未知状态先查单，不重复支付。'}
}
export function registerPaymentCheck(ctx,track,disposers){
  disposers.push(ctx.commands.register({
    name:'paycheck',description:'检查本地组件或显示官方购物入口，不发起支付',recordInput:false,
    input:{hint:'status | tb | mt | jd'},
    handler:track(async({agent,rawInput})=>{
      try{
        const header=agent?.session?.header
        if(!header?.cwd||header.origin==='subagent'||header.parentSession)throw Error('仅主会话')
        const line=String(rawInput??'').trim()
        const data=line===''||line==='status'?inspectPayment():checkoutGuide(line)
        return {kind:'success',text:JSON.stringify(data)}
      }catch(e){return {kind:'error',text:'只支持 status、tb、mt、jd。请勿提交支付凭证。'}}
    })
  }))
}
