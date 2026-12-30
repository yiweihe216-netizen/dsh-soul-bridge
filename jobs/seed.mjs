import {DatabaseSync} from 'node:sqlite'
import {roleStorage} from '../package/src/roles.js'
const db=new DatabaseSync('sandbox.db'),roles=roleStorage(db)
if(process.argv[2]==='rotate'){
 for(const persona of ['changed','stable'])roles.update('qq-a',{persona},roles.get('qq-a').revision)
}else for(const r of ['qq-a','qq-b'])roles.put(r,{persona:'stable'})
db.close()
