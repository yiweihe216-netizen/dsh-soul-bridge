import json,sys
for split,orig in [('calibration','cal'),('validation','val')]:
 a=list(map(json.loads,open(sys.argv[1]+'/'+split+'-40.jsonl')))
 b=list(map(json.loads,open('study/'+orig+'.jsonl')))
 assert len(a)==len(b) and all(not x['pass'] and all(x[k]==y[k] for k in ['id','article','score','truth','candidate']) for x,y in zip(a,b))
 print(split,len(a),'scores reproduced, released 0')
