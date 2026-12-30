import {ownerProfile} from './profile.mjs'
import {DatabaseSync} from 'node:sqlite'
import {roleStorage} from './package/src/roles.js'
const db=new DatabaseSync(':memory:')
const p=ownerProfile(roleStorage(db),'123456','demo','private:123456')
const show=()=>console.log(p.hint('文学')||'没有可注入的用户偏好')
p.handle('开启用户认知')
for(const line of ['我喜欢文学','我不再喜欢文学']){
 console.log('虚构自述',line)
 p.handle(line);show()
 const id=p.handle('查看用户认知').match(/[a-f0-9]{8}/)[0]
 console.log('模拟主人确认',p.handle('确认记忆 '+id));show()
}
console.log(p.handle('清空用户认知'));show();db.close()
