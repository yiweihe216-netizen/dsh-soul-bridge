import {cycle} from './cycle.mjs'
try{console.log(await cycle(...process.argv.slice(2,4)))}
catch{console.error('本轮中止，请核对数据库、项目 ID 和绑定目录。');process.exitCode=1}
