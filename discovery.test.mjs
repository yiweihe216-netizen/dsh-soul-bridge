import {discoveryTick,sourceLink} from './discovery.mjs'
import {growthEngine} from './growth.mjs'
import {goalTick} from './goals.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'leads-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const file=path.join(root,'history.jsonl'),out=path.join(root,'待核问题'),state={},now=Date.now()
 const seed={at:now,chatKey:'private:demo',tool:'web_search',ok:true,origin:'proactive',action:'search',query:'私人搜索词'}
 const a={title:'文学阅读方法',url:'https://www.bilibili.com/video/av123456?from=private',snippet:'私密摘要'}
 const b={title:'文学创作的局限',url:'https://tieba.baidu.com/p/123456'}
 const write=(items,patch={})=>fs.appendFileSync(file,JSON.stringify({...seed,results:items,...patch})+'\n')
 const run=()=>discoveryTick(root,state,'demo',file,now)
 growthEngine(state,'demo',now-86400000).ownerInput('开启人格成长')
 growthEngine(state,'demo',now-86400000).signal('文学',1)
 growthEngine(state,'demo',now).signal('文学',1)
 return {root,state,file,out,a,b,run,write,now}
}
test('same video and same headline do not count twice',t=>{
 const f=fixture(t)
 f.write([f.a,{...f.a,title:'文学再版',url:f.a.url.split('?')[0]+'?p=2'},{...f.b,title:f.a.title}])
 assert.equal(f.run().result,'等待新线索')
})
test('owner scope, freshness, failed searches, unknown sites and private data',t=>{
 const f=fixture(t)
 for(const patch of [{chatKey:'group:demo'},{chatKey:'private:other'},{ok:false},{backfilled:true},{at:f.now-31*86400000},{at:f.now+1},{tool:'taobao_search'}])f.write([f.a,f.b],patch)
 f.write([f.b,{...f.a,title:'文学密码测试'},{...f.a,url:'https://bilibili.com.example.org/video/av123'}])
 assert.equal(f.run().result,'等待新线索')
 assert.equal(sourceLink('https://tieba.baidu.com@other.example/p/123456'),undefined)
})
test('questions never become verified notes automatically and edits survive',t=>{
 const f=fixture(t)
 f.write([f.a,f.b])
 const r=f.run(),dest=path.join(f.out,r.name)
 assert.equal(r.count,2)
 const md=fs.readFileSync(dest,'utf8')
 assert.equal(md.match(/src_[a-f0-9]{24}/g).length,2)
 assert.match(md,/可能失效/)
 assert.doesNotMatch(md,/private|私密|私人|文学阅读方法/)
 fs.mkdirSync(path.join(f.root,'材料'))
 assert.equal(goalTick(f.root,f.state,'demo').result,'等待新材料')
 fs.writeFileSync(dest,'人工修改')
 assert.equal(f.run().result,'等待新线索')
 assert.equal(fs.readFileSync(dest,'utf8'),'人工修改')
 growthEngine(f.state,'demo').ownerInput('暂停人格成长')
 assert.equal(f.run().result,'未启用')
})
test('bounded tail, malformed records, mixed search and open',t=>{
 const f=fixture(t)
 fs.writeFileSync(f.file,'x'.repeat(1100000)+'\nnot-json\n')
 f.write([f.a])
 f.write([],{action:'open',page:{title:f.b.title,finalUrl:f.b.url}})
 assert.equal(f.run().count,2)
})
test('one file per tick, no symlink output',t=>{
 const f=fixture(t)
 f.write([f.a,f.b])
 fs.symlinkSync(f.root,f.out,'dir')
 assert.throws(f.run,/Invalid output/)
})
