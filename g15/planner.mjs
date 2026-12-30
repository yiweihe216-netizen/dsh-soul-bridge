export function plan(j,kind,order=null){
 if(!Array.isArray(j)||j.length>6||!j.every(r=>Array.isArray(r)&&r.length===7&&r.every((x,i)=>Number.isInteger(x)&&x>=(i<3?1:0)&&x<=[10,10,10,24,24,3,1][i])))throw Error('invalid')
 let best=[],value=-1
 function visit(ids,p,v){
  if(v>value){value=v;best=p}
  for(const i of order?ids.slice(0,1):ids){
   const [x,y,d,l,r,m,k]=j[i],choices=[]
   for(let h=0;h<2;h++)if(m&(1<<h)){
    for(let u=r;u+d<=l;u++)if(!p.some(([a,b,c])=>(b===h||k&&j[a][6])&&c<u+d&&u<c+j[a][2])){
     choices.push([i,h,u]);break
    }
   }
   const rest=ids.filter(a=>a!==i)
   if(order){
    choices.sort((a,b)=>a[2]-b[2]);choices.length=Math.min(1,choices.length)
    if(!choices.length)visit(rest,p,v)
   }
   for(const c of choices)visit(rest,p.concat([c]),v+[1,x*y,y][kind])
  }
 }
 visit(order??j.map((_,i)=>i),[],0)
 return best
}
