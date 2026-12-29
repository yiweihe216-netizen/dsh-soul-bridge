import {growthEngine} from './growth.mjs'
const s={},start=Date.parse('2026-12-01T02:00Z')
function step(n,event,fn){
 const now=start+n*86400000
 const get=()=>growthEngine(s,'demo',now)
 fn?.(get())
 const v=get().view()
 console.log('第'+(n+1)+'天',event,'→',v?.topics[0]?.trend??'暂无活跃兴趣','｜',v?.style??'暂停')
}
step(0,'开启',g=>g.ownerInput('开启人格成长'))
step(0,'自述喜欢文学',g=>g.signal('文学',1))
step(0,'同日重复',g=>g.signal('文学',1))
step(1,'又一次喜欢',g=>g.signal('文学',1))
for(const i of [2,3])step(i,'主人认可例子',g=>g.ownerInput('这次举例很有用'))
step(4,'一次反向体验',g=>g.signal('文学',-1))
step(4,'撤销反向体验',g=>g.ownerInput('撤销上次成长'))
step(20,'近期缺少新证据')
step(49,'旧证据退出活跃窗口')
console.log('\n另一条时间线：旧偏好与新体验不一致')
const a={}
for(const n of [0,1,2,3,4,5]){
 const f=()=>growthEngine(a,'demo',start+n*86400000)
 if(!n)f().ownerInput('开启人格成长')
 f().signal('文学',n<3?1:-1,n<3?'发现新视角':'内容重复')
 const review=f().review('文学')
 console.log('第'+(n+1)+'天',f().view().topics[0].trend,review?.task??'', '成长加分',f().bias('文学'))
}
