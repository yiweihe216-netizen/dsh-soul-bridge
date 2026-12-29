import {DatabaseSync} from 'node:sqlite'
import {ledger} from '../src/spend.js'
const db=new DatabaseSync(':memory:'),handle=ledger(db)
function cmd(line){
 console.log('/spend '+line)
 const res=handle({header:{cwd:'demo'}},line)
 console.log(JSON.stringify(res,null,2))
 return res
}
console.log('虚构报价，独立内存账本，退出后不保存。')
cmd('compare tb/18/3/0/1 jd/21/0/0/2 mt/16/3/1/2')
cmd('limit 30')
const id=cmd('hold lunch mt 18').记录.编号
cmd('hold lunch mt 18')
cmd('paid '+id+' 17.50')
cmd('list')
db.close()
