import {inspectPayment} from '../src/paycheck.js'
const x=inspectPayment()
for(const s of x.skills)console.log(s.name,s.installed?'发现组件 '+(s.version||'版本未知'):'未发现')
console.log('本地 CLI 文件',x.cliFound,'PATH 可见',x.onPath)
console.log(x.componentsDetected?'组件文件已发现，仍需在 DSH 内核验。':'组件不全或不在默认路径。')
console.log('钱包',x.wallet,'商家接入',x.merchantAccess,'支付',x.payment)
console.log(x.scope)
