import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {prepare} from './belief-fixture.mjs'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'views-demo-'))
try{
 console.log('虚构示例，模拟人工审核，不调用模型。')
 const {book,name}=await prepare(root)
 const show=()=>console.log(book.report('reading'))
 show()
 book.accept(name,book.inspect(name).token,'核对甲乙两个样本')
 show()
 const second=await prepare(root,2)
 console.log(book.plan("reading"))
 show()
 book.accept(second.name,book.inspect(second.name).token,'新样本出现相反结果')
 show()
 book.withdraw('reading',2,'需要重新确认题目难度')
 book.restore("reading",2,3,"重新检查适用条件")
 show()
 console.log(book.report('reading',true))
}finally{fs.rmSync(root,{recursive:true,force:true})}
