import {compareTrials} from './node_modules/dsh-soul-bridge/src/validation.js'
import fs from 'node:fs'
const [b,c]=JSON.parse(fs.readFileSync(0))
const pair=key=>({baseline:run(b,key),candidate:run(c,key)})
function run(x,key){return {verification:'artifact',ok:true,metrics:{complete:true,toolErrors:0},checks:[{name:key,ok:x[key]}]}}
const v=compareTrials(['raw401_4','view211_277'].map(pair))
console.log(JSON.stringify(v))
