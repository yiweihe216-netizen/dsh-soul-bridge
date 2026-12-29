// Explicit, local, model-independent portability. A digest is not a signature.
import {randomUUID} from 'node:crypto'
import {hash,oneLine,redact} from './util.js'

const FORMAT='dsh-soul-persona/v1', MAX=8192
const LIMITS={goal:3,lesson:4}
const ok=t=>typeof t==='string'&&t===t.trim()&&t.length>0&&t.length<=240&&
  t===oneLine(t)&&t===redact(t)&&
  !/(?:密码|密钥|身份证|验证码|手机号|银行卡|护照|家庭住址|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\d{7,}|https?:\/\/|[A-Za-z]:[\\/]|(?:^|\s)\/(?:home|Users|root|mnt)\/|password|secret|token|api.?key|private.?key|cookie|authorization)/iu.test(t)
const keys=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
  JSON.stringify(Object.keys(x).sort())===JSON.stringify([...k].sort())
const distinct=a=>new Set(a).size===a.length
const stringify=x=>JSON.stringify({format:x.format,scope:x.scope,core:x.core,goals:x.goals,lessons:x.lessons})

function validate(x){
  if(!keys(x,['format','scope','core','goals','lessons'])||x.format!==FORMAT||
    !['core','project'].includes(x.scope)||(x.core!==null&&!ok(x.core))||
    !Array.isArray(x.goals)||x.goals.length>LIMITS.goal||!x.goals.every(ok)||!distinct(x.goals)||
    !Array.isArray(x.lessons)||x.lessons.length>LIMITS.lesson||!x.lessons.every(ok)||!distinct(x.lessons)||
    (x.scope==='core'&&(x.goals.length||x.lessons.length)))throw Error('迁移包格式或内容不符合限制')
  const s=stringify(x)
  if(Buffer.byteLength(s)>MAX)throw Error('迁移包超出上限')
  return JSON.parse(s)
}
function encode(x){
  const data=stringify(validate(x))
  return Buffer.from(data).toString('base64url')+'.'+hash(data)
}
function decode(token){
  if(typeof token!=='string'||token.length>MAX*2||!/^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/.test(token))throw Error('迁移包无效')
  const [body,digest]=token.split('.')
  const b=Buffer.from(body,'base64url')
  if(b.length>MAX||b.toString('base64url')!==body)throw Error('迁移包无效')
  const raw=b.toString('utf8')
  if(hash(raw)!==digest)throw Error('迁移包校验失败')
  let value
  try{value=JSON.parse(raw)}catch{throw Error('迁移包 JSON 无效')}
  const v=validate(value)
  if(stringify(v)!==raw)throw Error('迁移包必须采用规范编码')
  return v
}

export function capsule(db,identity){
  const nonce=randomUUID()
  const read=(s)=>{
    if(!s?.header?.cwd||s.header.origin==='subagent'||s.header.parentSession)throw Error('迁移仅限主会话')
    const space='dir:'+s.header.cwd
    return {space,enabled:identity.status(s).enabled,event:db.prepare("SELECT coalesce(max(event),0) AS n FROM bridge_trait_events WHERE space IN (?, 'profile')").get(space).n,rows:db.prepare(
      "SELECT id,space,kind,body,state FROM bridge_traits WHERE space IN (?, 'profile') AND kind IN ('core','goal','lesson','mode') ORDER BY id DESC"
    ).all(space)}
  }
  function exportCapsule(s,scope){
    const {rows,space,enabled}=read(s)
    if(!enabled)throw Error('人格已暂停，请先确认是否需要恢复')
    const core=rows.find(r=>r.space==='profile'&&r.kind==='core'&&r.state==='active')
    let skipped=0
    const pick=(kind)=>{
      const values=[]
      for(const r of rows.filter(r=>r.space===space&&r.kind===kind&&r.state==='active')){
        if(!ok(r.body)){skipped++;continue}
        if(!values.includes(r.body)&&values.length<LIMITS[kind])values.push(r.body)
      }
      return values
    }
    if(core&&!ok(core.body))skipped++
    const payload=validate({format:FORMAT,scope,core:core&&ok(core.body)?core.body:null,
      goals:scope==='project'?pick('goal'):[],lessons:scope==='project'?pick('lesson'):[]})
    return {payload,token:encode(payload),skipped,
      warning:'明文与编码均非加密；仅离线复制到可信目标。请人工检查敏感信息。未包含用户画像、历史、文件、路径、权限或支付数据。'}
  }
  function inspect(s,token){
    const payload=decode(token)
    const {space,rows,enabled,event}=read(s)
    if(!enabled)throw Error('目标人格已暂停')
    const plan=[]
    const existingCore=rows.find(r=>r.space==='profile'&&r.kind==='core'&&r.state==='active')
    if(payload.core!==null){
      plan.push({kind:'core',body:payload.core,action:existingCore?(existingCore.body===payload.core?'skip-existing':'keep-local-core'):
        rows.some(r=>r.space==='profile'&&r.kind==='core'&&r.body===payload.core)?'skip-history':'activate-core'})
    }
    for(const [kind,arr] of [['goal',payload.goals],['lesson',payload.lessons]]){
      for(const body of arr){
        const exists=rows.some(r=>r.space===space&&r.kind===kind&&r.body===body)
        plan.push({kind,body,action:exists?'skip-history':kind==='goal'?'activate-goal':'pending-lesson'})
      }
    }
    const fingerprint=hash(JSON.stringify({nonce,space,rows,event,token,plan}))
    return {payload,plan,fingerprint,
      warning:'仅在目标主会话核对逐项内容后 apply。保留本地现有身份；新经验保持待审；不导入权限、任务执行记录或后台配置。'}
  }
  function command(s,arg){
    const [op='export',token,fingerprint,...extra]=arg.trim().split(/\s+/).filter(Boolean)
    if(['export','export-project'].includes(op)&&!token)return exportCapsule(s,op==='export'?'core':'project')
    if(op==='preview'&&token&&!fingerprint)return inspect(s,token)
    if(op!=='apply'||!token||!fingerprint||extra.length||!/^[a-f0-9]{64}$/.test(fingerprint))throw Error('capsule export | export-project | preview TOKEN | apply TOKEN FINGERPRINT')
    db.exec('BEGIN IMMEDIATE')
    try{
      const result=inspect(s,token)
      if(result.fingerprint!==fingerprint)throw Error('目标状态已变化或预览来自其他进程，请重新预览')
      const applied=[]
      // Source rows are newest first; insert oldest first to preserve display priority.
      for(const item of [...result.plan].reverse()){
        if(['activate-core','activate-goal','pending-lesson'].includes(item.action)){
          const r=identity.write(s,item.kind,item.body,'capsule-import')
          applied.push({kind:item.kind,action:item.action,id:String(r.id),state:r.state})
        }
      }
      db.exec('COMMIT')
      return {applied,skipped:result.plan.length-applied.length,warning:'只写入人格条目，没有执行目标或启用权限。新会话生效；经验须逐项 accept。'}
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  return {command}
}
