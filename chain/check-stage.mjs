import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
const files=Object.entries(JSON.parse(fs.readFileSync('original.json')))
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mismatch43-'))
try{
 const src=dir+'/invalid',out=dir+'/out'
 for(const [name,digest] of files){
  assert.match(digest,/^[0-9a-f]{64}$/)
  const f=path.resolve(src,name)
  assert.ok(f.startsWith(src+'/'))
  fs.mkdirSync(path.dirname(f),{recursive:true})
  fs.writeFileSync(f,'synthetic mismatch')
 }
 const r=spawnSync(process.execPath,['stage.mjs',src,out],{encoding:'utf8'})
 assert.notEqual(r.status,0);assert.match(r.stderr,/原始文件版本不匹配/)
 assert.ok(!fs.existsSync(out))
 console.log('PASS',files.length,'manifest hash entries; synthetic mismatch rejected before staging. No matching upstream supplied.')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
