import fs from 'node:fs'
import path from 'node:path'
const here=import.meta.dirname
const config=JSON.parse(fs.readFileSync(path.join(here,'protocol.json')))
for(const split of ['dev','holdout']){
 let seed=config.seed[split]
 const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
 const dev=split==='dev'
 const names=dev?['小山馆','南川站','青石园','林谷馆']:['静海楼','芦花港','松针馆','琉璃园','百川驿站']
 const rows=[]
 for(const group of ['revision','entity','time','indirect']){
  for(let i=0;i<12;i++){
   const truth=['P','N','U'][Math.floor(i/4)],j=i%4
   const name=names[rand(names.length)],key=(dev?'a':'x')+(100+rand(800))
   const day='2027-0'+(1+rand(8))+'-'+String(1+rand(23)).padStart(2,'0')
   const later=day.slice(0,-2)+String(Number(day.slice(-2))+1).padStart(2,'0')
   const subject=name+'〔'+key+'〕'
   const fact=(value,when=day,who=subject)=>who+'在'+when+value
   const yes=dev?['开放','开门','开放','对外开放']:['开门','对外开放','开放','正常开放']
   const no=dev?['关闭','停业','关闭','不开放']:['不开放','闭馆','关闭','不接待访客']
   const positive=fact(yes[j]),negative=fact(no[j])
   const uncertain=fact(['可能开放','是否开放尚未确定','消息未经核实','预计关闭'][j])
   let items
   if(group==='revision'){
    items=[positive,'更正 a：'+negative,'更正 b：'+positive,truth==='P'?negative:truth==='N'?'据报道，'+positive:uncertain]
    if(truth==='U'&&j<3)items=[positive,'更正 a：'+negative,['更正 a：'+positive,'更正 z：'+positive,'更正 b：'+fact('开放',later)][j],negative]
   }
   if(group==='entity'){
    const other=name+'〔'+key+'b〕'
    items=[positive,truth==='P'?'据公告，'+negative:truth==='N'?fact(no[j],day,other):fact(no[j],day,name)]
   }
   if(group==='time'){
    items=[positive,truth==='P'?negative:truth==='N'?fact(no[j],later):fact(no[j],['今天','上周','2027-02-30','近期'][j])]
   }
   if(group==='indirect'){
    const intro=(dev?['据报道，','公告称，','据通知，','现场消息：']:['通报称，','据公告，','据报道，','值班人员转述：'])[j]
    const value=truth==='P'?['不开放','未开门','停止接待','谢绝来访'][j]:['对外开放','开门','正常开放','照常接待'][j]
    items=[positive,truth==='U'?intro+uncertain:intro+fact(value)]
   }
   rows.push({group,id:group+'-'+i,truth,items})
  }
 }
 for(let i=rows.length-1;i;i--){const j=rand(i+1);[rows[i],rows[j]]=[rows[j],rows[i]]}
 fs.writeFileSync(path.join(here,split+'.json'),JSON.stringify(rows,null,2)+'\n')
}
