import fs from 'node:fs'
import path from 'node:path'
import {think} from './think.mjs'
import {beliefBook} from './beliefs.mjs'
export async function prepare(root,phase=1,owner='123456',verdict='pass'){
 const folder=path.join(root,'材料')
 fs.mkdirSync(folder,{recursive:true})
 const prior='# 怎样看待文学阅读练习？\n支持 | first | 样本甲在练习后得分增加。\n支持 | other | 样本乙在练习后得分增加。'
 const extra='\n反例 | third | 样本丙在更换题型后得分降低。'
 fs.writeFileSync(path.join(folder,'reading.md'),prior+(phase===1?'':extra))
 const draft={claim:phase===1?'两个样本练习后的得分均有提高。':'练习后的分数变化方向不一致，不能假定会迁移到新题型。',paragraph:'本例只有虚构的观察摘要。',limit:'缺少随机分组和等难度对照。',test:'增加等难度的陌生题型进行比较。',citations:[{ref:'first',quote:'样本甲在练习后得分增加'},phase===1?{ref:'other',quote:'样本乙在练习后得分增加'}:{ref:'third',quote:'样本丙在更换题型后得分降低'}]}
 const review={verdict,reason:'保留不确定性。',challenge:'题目难度是否可比？'}
 const dir=path.join(root,'观点候选')
 const before=fs.existsSync(dir)?fs.readdirSync(dir):[]
 await think(root,'demo',async i=>i?review:draft,'reading.md')
 const name=fs.readdirSync(dir).find(n=>!before.includes(n))
 const book=beliefBook(root,owner)
 return {book,name,file:path.join(dir,name)}
}
