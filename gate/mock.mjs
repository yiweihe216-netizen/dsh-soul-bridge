// Synthetic privileged local viewer. Only the test owns the ticket mint.
export function mock(sessionQuery){
 const grants=new WeakMap(),used=new WeakSet(),offers=[],seen=[]
 let port,epoch='boot1'
 const adapter={
  sessionQuery,
  mount(fn){port=fn;return ()=>{epoch+='x';port=null}},
  claim(t){if(!grants.has(t)||used.has(t))return false;used.add(t);return true},
  verify(t){const g=grants.get(t);if(g?.epoch===epoch)return g},
  offer(t,open){offers.push(open)},
  display(t,s){if(!this.verify(t))return false;seen.push(JSON.parse(s));return true}
 }
 const issue=(header,op,arg='',extra={})=>{
  const t={}
  grants.set(t,{verified:true,localHuman:true,destination:'private-local',principal:'owner',epoch,id:'live',...header,op,arg,...extra})
  return t
 }
 return {adapter,issue,seen,offers,send:(...a)=>port(...a),grant:t=>grants.get(t),rotate(){epoch+='x'},
  async call(h,raw){
   const [op,...parts]=raw.split(' '),t=issue(h,op,parts.join(' '))
   if(!await port(t)||offers.length&&!offers.pop()())throw Error('request rejected')
   return seen.pop()
  }}
}
