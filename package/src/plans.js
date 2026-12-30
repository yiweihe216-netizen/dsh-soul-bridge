// Local, deterministic tools. No filesystem, callbacks, model or network.
const cost=Object.freeze({links:1,reconcile:2,coverage:2})
const list=x=>Array.isArray(x)&&x.length<=128
const label=x=>typeof x==='string'&&x.length>0&&x.length<=100&&!/[\x00-\x1f]/.test(x)
export function parsePlans(raw){
 if(typeof raw!=='string'||raw.length>16384)throw Error('size')
 const items=JSON.parse(raw)
 // Wire alphabet excludes escapes and quoted punctuation, also reject duplicate keys.
 if(!list(items)||!items.length||/\\/.test(raw)||(raw.match(/:/g)||[]).length!==items.length*3)throw Error('syntax')
 for(const x of items){
  if(!x||Object.keys(x).sort().join()!=='action,id,resource'||!Object.values(x).every(v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{0,64}$/.test(v))||!x.id)throw Error('schema')
  if(x.resource?!Object.hasOwn(cost,x.action):!['confirm','abstain'].includes(x.action))throw Error('action')
 }
 if(new Set(items.map(x=>x.id)).size!==items.length)throw Error('duplicate')
 return items
}
export function calculate(p,r){
 const fail=()=>{throw Error('data')}
 if(p.action==='coverage'){
  if(!list(r.topics)||!list(r.notes)||!r.topics.every(label)||!r.notes.every(label))fail()
  return [...new Set(r.topics.filter(x=>!r.notes.includes(x)))]
 }
 if(p.action==='links'){
  if(!list(r.nodes)||!r.nodes.every(label)||!list(r.edges)||!r.edges.every(x=>list(x)&&x.length===2&&x.every(label)&&r.nodes.includes(x[0])))fail()
  return r.edges.filter(x=>!r.nodes.includes(x[1]))
 }
 if(p.action!=='reconcile'||!list(r.counts))fail()
 const seen=new Set(),out=[]
 for(const row of r.counts){
  if(!list(row)||row.length!==4||!label(row[0])||seen.has(row[0])||!row.slice(1).every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9))fail()
  const [k,start,used,actual]=row;seen.add(k)
  const diff=actual-start+used
  if(diff)out.push([k,diff])
 }
 return out
}
export function price(action){return cost[action]}
