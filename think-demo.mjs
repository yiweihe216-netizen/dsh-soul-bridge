import {think} from './think.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'think-demo-'))
try{
 fs.mkdirSync(path.join(root,'材料'))
 fs.copyFileSync(new URL('./示例/材料/recall.md',import.meta.url),path.join(root,'材料','recall.md'))
 const fixture=[
 {claim:'这两条记录不足以说明先回忆能普遍提高隔日成绩。',paragraph:'甲组在相同学习时长下均分提高，首次接触概念的乙组均分却降低。一个值得检验的解释是，学习者能否从记忆里找到线索，可能影响回忆练习的效果。乙组的结果提示我们关注先备知识，但材料没有交代甲组是否学过这些概念，无法把差异归因于熟悉程度。',limit:'缺少基线分数、样本量与试题可比性信息，均分也无法反映每个人的变化。',test:'先做前测，再按已有知识分层。每层随机安排先回忆再复习或直接复习，保持学习总时长一致。第二天使用等值题，分别比较两种练习方式的平均差异。',citations:[{ref:'demo_a',quote:'相同学习时长下隔日均分提高'},{ref:'demo_b',quote:'首次接触概念的学习者隔日均分降低'}]},
 {verdict:'revise',reason:'两条来源只描述变化方向，尚未说明均分相对于何种基准提高或降低。应先写明对照条件，再解释练习效果。',challenge:'如果两组实际使用的对照条件不同，现有比较还能说明什么？'}]
 console.log('固定样例回放，非本地模型生成或评分。')
 const label=await think(root,'固定演示',async i=>fixture[i],'recall.md')
 const dir=path.join(root,'观点候选')
 console.log(fs.readFileSync(path.join(dir,fs.readdirSync(dir)[0]),'utf8'))
 if(label!=='退回修改')throw Error('演示状态异常')
}finally{fs.rmSync(root,{recursive:true,force:true})}
