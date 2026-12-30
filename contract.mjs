// Offline only. Execute local adapter source, never material text, as code.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {pathToFileURL} from 'node:url'
const load=n=>fs.readFileSync(new URL('./'+n+'.mjs',import.meta.url),'utf8')
const modules=['study','discovery','profile','beliefs'].map(n=>load(n).split('// BEGIN embedded')[1].split('// END embedded')[0]).join('\n')
const handler=load('adapt-qq').split('`    const viewRequest=')[1].split('    noteOwnerConfirmations(text)')[0]
const run=new Function('fs','path','crypto','process','roleStore','ownerId','agentPreset','chatKey','event','text','sendToQq',modules+'\nreturn (async()=>{const viewRequest='+handler+'})()')
export async function replay(root,{owner='123456',preset='qq-girlfriend',chat='private:'+owner,user=owner,type='private',text='查看分层认知 reading',store=new Map()}={}){
 const messages=[]
 await run(fs,path,crypto,{env:{DSH_QQ_VIEWS_DIR:root,DSH_QQ_CLIPS_DIR:root}},store,owner,preset,chat,{user_id:user,message_type:type},text,(to,body)=>messages.push({to,body}))
 return messages
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)console.log(JSON.stringify(await replay(process.argv[2],JSON.parse(process.argv[3]||'{}'))))
