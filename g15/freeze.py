import random,json
def group(seed,n):
 r=random.Random(seed)
 return [[[r.randint(1,5),r.randint(1,5),r.randint(1,4),r.randint(4,10),r.randrange(4),r.choice([1,2,3]),r.randrange(2)] for _ in range(5)] for _ in range(n)]
x=dict(train=group(1401,2),validation=group(1402,3),post=group(1403,4))
x['reject']=[[[1,1,2,5,0,0,0]],[[2,3,4,2,1,3,0]]]
json.dump(x,open('g15/data.json','w'))
json.dump(dict(instruction='按批次返回 JSON 数组。每批给一个数组，元素为 [任务零基序号,机器号,整数开始时刻]，每任务最多一次，可跳过。机器0和1各自互斥，工具标记1的任务还共用唯一工具。不可抢占，开始不得早于释放，结束不得晚于截止。机器资格位掩码1允许0，2允许1，3允许两者，0均不可用。各批独立，最大化按期完成的影响×紧迫之和。无可行任务返回空数组。每行依次影响、紧迫、时长、截止、释放、资格、工具。只给 JSON。',batches=x['post']+x['reject']),open('g15/blind.json','w'),ensure_ascii=False)
