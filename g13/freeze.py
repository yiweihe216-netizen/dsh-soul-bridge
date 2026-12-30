import json,random,itertools
def batch(seed,n):
 r=random.Random(seed);return [[[r.randint(1,5),r.randint(1,5),r.randint(1,5),r.randint(1,9)] for _ in range(4)] for _ in range(n)]
def truth(j):
 def score(p):
  t=v=0
  for i in p:
   a,b,d,l=j[i];t+=d
   if t<=l:v+=a*b
  return v
 return list(max(itertools.permutations(range(len(j))),key=score))
for k,s,n in [('events',1301,2),('validation',1302,3),('desk',1303,4),('maintenance',1304,4)]:
 data=batch(s,n)
 json.dump(data if k!='events' else [[x,truth(x)] for x in data],open('g13/'+k+'.json','w'))
json.dump([[[1,1,1,10],[1,1,1,10]],[[5,5,4,1],[1,1,3,1]]],open('g13/neutral.json','w'))
