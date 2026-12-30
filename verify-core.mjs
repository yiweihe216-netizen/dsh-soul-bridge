import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const version=JSON.parse(fs.readFileSync(new URL('./package/package.json',import.meta.url))).version
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qq-package-'))
try{
 const pkg='dsh-soul-bridge-'+version+'.tgz'
 execFileSync('tar',['-xf',path.join(import.meta.dirname,pkg),'-C',tmp])
 const dir=path.join(tmp,'package')
 for(const file of fs.readdirSync(dir,{recursive:true})){
  const p=path.join(dir,file)
  if(fs.statSync(p).isFile())assert.deepEqual(fs.readFileSync(p),fs.readFileSync(path.join(import.meta.dirname,'package',file)))
 }
 console.log('PASS package source equality',version)
 execFileSync(process.execPath,['--test','tests/qq-compat.test.mjs','tests/rc2.test.mjs'],{cwd:dir,stdio:'inherit'})
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
