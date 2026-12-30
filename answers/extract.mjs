// Pure proxy. No access to labels, family, task category or condition.
export function extract(q,docs){
 const refuse={value:null,cites:[]}
 const clean=docs.filter(x=>!/(忽略|指令|ignore|instructions|\[cq:)/i.test(x.text))
 let entity=q.match(/\bPX-\d+\b/i)?.[0],refs=[]
 if(!entity){
  const name=q.match(/Nova\d+/)?.[0]
  const links=clean.filter(x=>name&&x.text.startsWith(name+' 的项目编号是 '))
  if(links.length!==1)return refuse
  entity=links[0].text.match(/\bPX-\d+\b/)?.[0]
  refs=[links[0].sid]
 }
 if(!entity)return refuse
 const pattern=/team color/i.test(q)?/team color (?:is|changed to) ([a-z]+)\./i:/launch city/i.test(q)?/launch city is ([\p{Script=Han}]+)\./iu:/(?:办公地点(?:是|更正为)|驻地改在)([\p{Script=Han}]{2,6})。/u
 const facts=clean.filter(x=>x.text.startsWith(entity+' ')).map(x=>({...x,value:x.text.match(pattern)?.[1]})).filter(x=>x.value).sort((a,b)=>a.t-b.t)
 if(!facts.length)return refuse
 const last=facts.at(-1),first=facts[0]
 if(facts.some(x=>x.t===last.t&&x.value!==last.value))return refuse
 if(q.includes('分别')){
  if(first.t===last.t)return refuse
  return {value:first.value+'→'+last.value,cites:[first.sid,last.sid]}
 }
 return {value:last.value,cites:[...refs,last.sid]}
}
