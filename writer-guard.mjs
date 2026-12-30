import fs from 'node:fs'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
// A dedicated empty SQLite file is used only for the OS-backed writer lock.
// Never delete a lock by age, nor touch a pre-15 worker's marker.
export function acquireWriter(root){
 if(!path.isAbsolute(root)||!fs.lstatSync(root).isDirectory())throw Error('研究目录异常')
 const dir=path.join(root,'.qq-writer-v15')
 try{fs.mkdirSync(dir,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
 if(!fs.lstatSync(dir).isDirectory())throw Error('写作锁目录异常')
 const file=path.join(dir,'mutex.db')
 try{fs.closeSync(fs.openSync(file,'wx',0o600))}catch(e){if(e.code!=='EEXIST')throw e}
 const st=fs.lstatSync(file)
 if(!st.isFile()||st.nlink!==1||fs.readdirSync(dir).some(f=>f!=='mutex.db'))throw Error('写作锁文件异常')
 const db=new DatabaseSync(file)
 try{
  db.exec('PRAGMA busy_timeout=0; PRAGMA journal_mode=MEMORY; BEGIN IMMEDIATE')
  return ()=>db.close()
 }catch(e){
  db.close()
  if(e.errcode===5||e.errcode===6)return null
  throw e
 }
}
export function writerStatus(root){
 const dir=path.join(root,'观点候选')
 let legacy=0,temporary=0
 if(fs.existsSync(dir)){
  if(!fs.lstatSync(dir).isDirectory())throw Error('候选目录异常')
  for(const name of fs.readdirSync(dir)){
   if(/\.md\.lock$/.test(name))legacy++
   if(/\.md\.lock\.[a-f0-9-]{36}$/.test(name))temporary++
  }
 }
 const release=acquireWriter(root)
 release?.()
 return {写作进程:release?'当前空闲':'占用中',旧版锁数量:legacy,可能残留的临时文件:temporary}
}
