import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {captureClip} from './clips.mjs'
const url='https://www.bilibili.com/video/av123456'
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'clip-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 return {root,save:(u,d,c)=>captureClip(root,'1','private:1',u,d,c),read:r=>fs.readFileSync(path.join(root,'未核摘录',r.name),'utf8')}
}
test('owner only and no title fallback',t=>{
 const {root,save}=fixture(t),d={subtitle:'模拟字幕内容'}
 for(const chat of ['group:1','private:2'])assert.equal(captureClip(root,'1',chat,url,d),null)
 for(const u of ['https://example.com/',url+'/bad'])assert.equal(save(u,d),null)
 assert.equal(save(url,{title:'标题没有正文',comments:['这是评论']}),null)
 assert.deepEqual(fs.readdirSync(root),[])
})
test('parts share source but preserve distinct clips',t=>{
 const {save,read}=fixture(t),d={subtitle:'模拟字幕内容',comments:['个人评论内容','电话13800000000']}
 const a=save(url+'?track=secret',d),b=save(url+'?p=2',d,true)
 assert.equal(a.ref,b.ref)
 assert.notEqual(a.name,b.name)
 assert.equal(save(url,d).created,false)
 assert.doesNotMatch(read(a),/secret|个人评论内容/)
 assert.match(read(b),/个人评论内容/)
 assert.doesNotMatch(read(b),/138000/)
})
test('caption and page text do not impersonate subtitles',t=>{
 const {save,read}=fixture(t),d={caption:'这是模拟文案',body:'这是页面文本',subtitle:'这是模拟字幕'}
 const a=read(save('https://www.douyin.com/video/123456789',d))
 assert.match(a,/这是模拟文案/)
 assert.doesNotMatch(a,/这是模拟字幕|这是页面文本/)
 assert.match(read(save('https://tieba.baidu.com/p/123456',d)),/这是页面文本/)
})
